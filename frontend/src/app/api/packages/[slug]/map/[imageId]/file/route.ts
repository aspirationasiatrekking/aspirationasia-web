import { connection } from "next/server";
import { readBoundedBody } from "@/lib/api/admin-gallery-server";

type Context = {
  params: Promise<{
    slug: string;
    imageId: string;
  }>;
};

const SLUG_PATTERN =
  /^[a-z0-9]+(-[a-z0-9]+)*$/;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store",
};

function reject(
  detail: string,
  status: number
) {
  return Response.json(
    { detail },
    {
      status,
      headers: NO_CACHE_HEADERS,
    }
  );
}

export async function GET(
  _request: Request,
  context: Context
) {
  await connection();

  const {
    slug,
    imageId,
  } = await context.params;

  if (
    slug.length > 200 ||
    !SLUG_PATTERN.test(slug) ||
    !UUID_PATTERN.test(imageId)
  ) {
    return reject(
      "Image not found.",
      404
    );
  }

  const baseUrl = process.env.API_BASE_URL;

  if (!baseUrl) {
    return reject(
      "Image service unavailable.",
      503
    );
  }

  try {
    const response = await fetch(
      `${baseUrl.replace(/\/+$/, "")}/packages/${encodeURIComponent(slug)}/map/${imageId}/file`,
      {
        headers: {
          Accept: "image/webp",
        },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      }
    );

    if (response.status === 404) {
      return reject(
        "Image not found.",
        404
      );
    }

    if (!response.ok) {
      return reject(
        "Image temporarily unavailable.",
        503
      );
    }

    if (
      response.headers.get("content-type") !==
      "image/webp"
    ) {
      return reject(
        "Invalid image response.",
        502
      );
    }

    const contentLength = Number(
      response.headers.get("content-length")
    );

    if (
      !Number.isSafeInteger(contentLength) ||
      contentLength <= 0 ||
      contentLength > MAX_IMAGE_BYTES
    ) {
      return reject(
        "Invalid image size.",
        502
      );
    }

    const data = await readBoundedBody(response.body, MAX_IMAGE_BYTES, 20000);

    if (data.byteLength !== contentLength) {
      return reject(
        "Incomplete image response.",
        502
      );
    }

    return new Response(data, {
      status: 200,
      headers: {
        ...NO_CACHE_HEADERS,
        "Content-Type": "image/webp",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return reject(
      "Image temporarily unavailable.",
      503
    );
  }
}