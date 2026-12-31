import "server-only";

import { MAX_IMAGE_UPLOAD_BYTES } from "@/lib/image-upload";
import { createClient } from "@/lib/supabase/server";

type GalleryAction =
  | "list"
  | "upload"
  | "reorder"
  | "update"
  | "delete"
  | "file";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_JSON_BYTES = 16 * 1024;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NO_CACHE_HEADERS = {
  "Cache-Control": "private, no-store",
};

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/octet-stream",
]);

export class ProxyError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
  }
}

function reject(detail: string, status: number) {
  return Response.json(
    { detail },
    {
      status,
      headers: NO_CACHE_HEADERS,
    }
  );
}

export async function readBoundedBody(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes: number,
  timeoutMs: number
): Promise<ArrayBuffer> {
  if (!stream) {
    throw new ProxyError(
      "Request body is required.",
      400
    );
  }

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];

  let received = 0;
  let timedOut = false;

  const timeout = setTimeout(() => {
    timedOut = true;

    void reader.cancel().catch(() => {});
  }, timeoutMs);

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (timedOut) {
        throw new ProxyError(
          "Request timed out.",
          408
        );
      }

      if (done) break;

      received += value.byteLength;

      if (received > maxBytes) {
        await reader.cancel();

        throw new ProxyError(
          "Request body is too large.",
          413
        );
      }

      chunks.push(value);
    }

    const result = new Uint8Array(received);

    let offset = 0;

    for (const chunk of chunks) {
      result.set(chunk, offset);

      offset += chunk.byteLength;
    }

    return result.buffer;
  } finally {
    clearTimeout(timeout);

    reader.releaseLock();
  }
}

function upstreamError(
  status: number,
  action: GalleryAction
): Response {
  switch (status) {
    case 401:
      return reject(
        "Invalid or expired session.",
        401
      );

    case 403:
      return reject(
        "Access denied or MFA required.",
        403
      );

    case 404:
      return reject(
        "Package or gallery image not found.",
        404
      );

    case 409:
      return reject(
        action === "upload"
          ? "Gallery is full or the package is not editable."
          : "Gallery cannot be modified. Refresh and try again.",
        409
      );

    case 408:
      return reject(
        "Image upload timed out.",
        408
      );

    case 413:
      return reject(
        "Image exceeds the maximum upload size.",
        413
      );

    case 415:
      return reject(
        "Unsupported image format.",
        415
      );

    case 422:
      return reject(
        action === "upload"
          ? "Invalid image or image exceeds processing limits."
          : "Please check the submitted information.",
        422
      );

    default:
      return reject(
        "Gallery service unavailable. Please try again.",
        503
      );
  }
}

export async function galleryRequest(
  request: Request,
  packageId: string,
  action: GalleryAction,
  imageId?: string
): Promise<Response> {
  if (!UUID_PATTERN.test(packageId)) {
    return reject(
      "Invalid package ID.",
      422
    );
  }

  const requiresImage =
    action === "update" ||
    action === "delete" ||
    action === "file";

  if (
    requiresImage &&
    (!imageId || !UUID_PATTERN.test(imageId))
  ) {
    return reject(
      "Invalid image ID.",
      422
    );
  }

  const isMutation =
    action === "upload" ||
    action === "reorder" ||
    action === "update" ||
    action === "delete";

  if (isMutation) {
    const allowedOrigin =
      process.env.ADMIN_APP_ORIGIN;

    if (!allowedOrigin) {
      return reject(
        "Server configuration missing.",
        503
      );
    }

    if (
      request.headers.get("origin") !==
      allowedOrigin
    ) {
      return reject(
        "Request origin not allowed.",
        403
      );
    }
  }

  try {
    const supabase = await createClient();

    const { data, error } =
      await supabase.auth.getSession();

    const accessToken =
      data.session?.access_token;

    if (error || !accessToken) {
      return reject(
        "Authentication required.",
        401
      );
    }

    const baseUrl =
      process.env.ADMIN_API_BASE_URL;

    if (!baseUrl) {
      return reject(
        "Admin API configuration missing.",
        503
      );
    }

    const base = baseUrl.replace(/\/+$/, "");

    let path =
      `/api/v1/admin/packages/${packageId}/gallery`;

    let method = "GET";

    const headers: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      Accept:
        action === "file"
          ? "image/webp"
          : "application/json",
    };

    let body: ArrayBuffer | undefined;

    if (
      action === "upload" ||
      action === "update" ||
      action === "reorder"
    ) {
      const isUpload = action === "upload";

      const contentType = request.headers
        .get("content-type")
        ?.split(";")[0]
        .trim()
        .toLowerCase();

      const encoding =
        request.headers.get("content-encoding") ||
        "identity";

      if (encoding.toLowerCase() !== "identity") {
        return reject(
          "Encoded request bodies are not supported.",
          415
        );
      }

      if (isUpload) {
        if (
          !contentType ||
          !ALLOWED_IMAGE_TYPES.has(contentType)
        ) {
          return reject(
            "Unsupported image format.",
            415
          );
        }
      } else if (
        contentType !== "application/json"
      ) {
        return reject(
          "JSON request required.",
          415
        );
      }

      const maxBytes = isUpload
        ? MAX_IMAGE_UPLOAD_BYTES
        : MAX_JSON_BYTES;

      const rawLength =
        request.headers.get("content-length");

      let declaredLength: number | undefined;

      if (rawLength !== null) {
        if (!/^\d{1,16}$/.test(rawLength)) {
          return reject(
            "Invalid content length.",
            400
          );
        }

        declaredLength = Number(rawLength);

        if (declaredLength > maxBytes) {
          return reject(
            "Request body is too large.",
            413
          );
        }
      }

      // Verify staff access before reading large uploads.
      if (isUpload) {
        const authorization = await fetch(
          `${base}/api/v1/admin/me`,
          {
            headers: {
              Authorization:
                `Bearer ${accessToken}`,
              Accept: "application/json",
            },
            cache: "no-store",
            redirect: "error",
            signal: AbortSignal.timeout(10000),
          }
        );

        if (!authorization.ok) {
          return upstreamError(
            authorization.status,
            action
          );
        }

        const profile = await authorization.json();

        const permissions: unknown =
          profile.permissions;

        if (
          !Array.isArray(permissions) ||
          !permissions.includes("packages.read") ||
          !permissions.includes("packages.update")
        ) {
          return reject(
            "Package update permission required.",
            403
          );
        }
      }

      body = await readBoundedBody(
        request.body,
        maxBytes,
        isUpload ? 60000 : 10000
      );

      if (body.byteLength === 0) {
        return reject(
          "Request body is empty.",
          422
        );
      }

      if (
        declaredLength !== undefined &&
        body.byteLength !== declaredLength
      ) {
        return reject(
          "Incomplete request body.",
          400
        );
      }

      headers["Content-Type"] =
        contentType || "application/json";
    }

    switch (action) {
      case "upload":
        method = "POST";
        break;

      case "reorder":
        method = "PUT";
        path += "/order";
        break;

      case "update":
        method = "PATCH";
        path += `/${imageId}`;
        break;

      case "delete":
        method = "DELETE";
        path += `/${imageId}`;
        break;

      case "file":
        path += `/${imageId}/file`;
        break;
    }

    const upstream = await fetch(
      `${base}${path}`,
      {
        method,
        headers,
        body,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(
          action === "upload" ? 120000 : 20000
        ),
      }
    );

    if (!upstream.ok) {
      return upstreamError(
        upstream.status,
        action
      );
    }

    if (upstream.status === 204) {
      return new Response(null, {
        status: 204,
        headers: NO_CACHE_HEADERS,
      });
    }

    if (action === "file") {
      const contentType = upstream.headers.get(
        "content-type"
      );

      if (contentType !== "image/webp") {
        return reject(
          "Invalid image response.",
          502
        );
      }

      const image = await readBoundedBody(
        upstream.body,
        MAX_IMAGE_BYTES,
        20000
      );

      if (image.byteLength === 0) {
        return reject(
          "Empty image response.",
          502
        );
      }

      return new Response(image, {
        status: 200,
        headers: {
          ...NO_CACHE_HEADERS,
          "Content-Type": "image/webp",
          "Content-Disposition": "inline",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    return Response.json(
      await upstream.json(),
      {
        status: upstream.status,
        headers: NO_CACHE_HEADERS,
      }
    );
  } catch (error) {
    if (error instanceof ProxyError) {
      return reject(
        error.message,
        error.status
      );
    }

    return reject(
      "Gallery service unavailable.",
      503
    );
  }
}