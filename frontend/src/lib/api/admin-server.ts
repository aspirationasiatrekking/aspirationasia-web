import "server-only";

import { createClient } from "@/lib/supabase/server";

type AdminPath =
  | "/api/v1/admin/me"
  | "/api/v1/admin/packages";

const NO_CACHE_HEADERS = {
  "Cache-Control": "private, no-store",
};

function respond(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: NO_CACHE_HEADERS,
  });
}

async function adminRequest(
  path: AdminPath,
  method: "GET" | "POST",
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

    const response = await fetch(url, {
      method,
      headers: {
        Authorization:
          `Bearer ${data.session.access_token}`,
        Accept: "application/json",
        ...(method === "POST"
          ? { "Content-Type": "application/json" }
          : {}),
      },
      body:
        method === "POST"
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

    if (response.status === 409) {
      return respond(
        {
          detail:
            "A package with this URL slug already exists.",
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
  return adminRequest(
    path,
    "POST",
    undefined,
    body
  );
}