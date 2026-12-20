import "server-only";

import { createClient } from "@/lib/supabase/server";

type AdminPath =
  | "/api/v1/admin/me"
  | "/api/v1/admin/packages";

type PackagePath = `/api/v1/admin/packages/${string}`;

const NO_CACHE_HEADERS = {
  "Cache-Control": "private, no-store",
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function respond(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: NO_CACHE_HEADERS,
  });
}

async function adminRequest(
  path: AdminPath | PackagePath,
  method: "GET" | "POST" | "PUT",
  params?: URLSearchParams,
  body?: unknown
) {
  try {
    const supabase = await createClient();

    const { data, error } =
      await supabase.auth.getSession();

    if (error || !data.session?.access_token) {
      return respond(
        { detail: "Authentication required." },
        401
      );
    }

    const baseUrl = process.env.ADMIN_API_BASE_URL;

    if (!baseUrl) {
      return respond(
        { detail: "Admin API configuration is missing." },
        503
      );
    }

    const url = new URL(
      `${baseUrl.replace(/\/+$/, "")}${path}`
    );

    if (params) {
      url.search = params.toString();
    }

    const hasBody = method !== "GET";

    const response = await fetch(url, {
      method,
      headers: {
        Authorization:
          `Bearer ${data.session.access_token}`,
        Accept: "application/json",
        ...(hasBody
          ? { "Content-Type": "application/json" }
          : {}),
      },
      body: hasBody
        ? JSON.stringify(body)
        : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });

    if (response.status === 401) {
      return respond(
        { detail: "Invalid or expired session." },
        401
      );
    }

    if (response.status === 403) {
      return respond(
        { detail: "Access denied or MFA required." },
        403
      );
    }

    if (response.status === 404) {
      return respond(
        { detail: "Package not found." },
        404
      );
    }

    if (response.status === 409) {
      const conflict = await response.json().catch(() => null);
      if (conflict?.detail === "Remove itinerary days before reducing package duration.") {
        return respond({ detail: conflict.detail }, 409);
      }
      return respond(
        {
          detail:
            method === "POST"
              ? "A package with this URL slug already exists."
              : "Only draft packages can be edited.",
        },
        409
      );
    }

    if (response.status === 422) {
      return respond(
        { detail: "Please check the submitted information." },
        422
      );
    }

    if (!response.ok) {
      return respond(
        { detail: "Admin service unavailable." },
        503
      );
    }

    return respond(
      await response.json(),
      response.status
    );
  } catch {
    return respond(
      { detail: "Admin service unavailable." },
      503
    );
  }
}

export function adminGet(
  path: AdminPath,
  params?: URLSearchParams
) {
  return adminRequest(path, "GET", params);
}

export function adminPost(
  path: "/api/v1/admin/packages",
  body: unknown
) {
  return adminRequest(path, "POST", undefined, body);
}

export async function adminGetPackage(packageId: string) {
  if (!UUID_PATTERN.test(packageId)) {
    return respond({ detail: "Invalid package ID." }, 422);
  }

  return adminRequest(
    `/api/v1/admin/packages/${packageId}`,
    "GET"
  );
}

export async function adminUpdatePackage(
  packageId: string,
  body: unknown
) {
  if (!UUID_PATTERN.test(packageId)) {
    return respond({ detail: "Invalid package ID." }, 422);
  }

  return adminRequest(
    `/api/v1/admin/packages/${packageId}`,
    "PUT",
    undefined,
    body
  );
}

export async function adminGetPackageContent(
  packageId: string
) {
  if (!UUID_PATTERN.test(packageId)) {
    return respond({ detail: "Invalid package ID." }, 422);
  }

  return adminRequest(
    `/api/v1/admin/packages/${packageId}/content`,
    "GET"
  );
}

export async function adminUpdatePackageContent(
  packageId: string,
  body: unknown
) {
  if (!UUID_PATTERN.test(packageId)) {
    return respond({ detail: "Invalid package ID." }, 422);
  }

  return adminRequest(
    `/api/v1/admin/packages/${packageId}/content`,
    "PUT",
    undefined,
    body
  );
}