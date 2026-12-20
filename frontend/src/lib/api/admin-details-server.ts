import "server-only";

import { createClient } from "@/lib/supabase/server";
import { ProxyError, readBoundedBody } from "./admin-gallery-server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { "Cache-Control": "private, no-store" };
const MAX_BYTES = 262144;

function reject(detail: string, status: number) {
  return Response.json({ detail }, { status, headers: NO_STORE });
}

export async function detailsRequest(request: Request, packageId: string, section: "details" | "status") {
  if (!UUID.test(packageId)) return reject("Invalid package ID.", 422);
  const mutation = request.method === "PUT";
  if ((section === "status" || request.method !== "GET") && !mutation) return reject("Method not allowed.", 405);
  if (mutation && (!process.env.ADMIN_APP_ORIGIN || request.headers.get("origin") !== process.env.ADMIN_APP_ORIGIN)) {
    return reject("Request origin not allowed.", 403);
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (error || !token) return reject("Authentication required.", 401);
    const base = process.env.ADMIN_API_BASE_URL?.replace(/\/+$/, "");
    if (!base) return reject("Admin API configuration missing.", 503);
    const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };
    let body: ArrayBuffer | undefined;
    if (mutation) {
      const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
      if (type !== "application/json" || (request.headers.get("content-encoding") ?? "identity").toLowerCase() !== "identity") {
        return reject("Unencoded JSON request required.", 415);
      }
      const length = request.headers.get("content-length");
      if (length !== null && !/^\d{1,16}$/.test(length)) return reject("Invalid content length.", 400);
      if (length !== null && Number(length) > MAX_BYTES) return reject("Content is too large.", 413);

      const authorization = await fetch(base + "/api/v1/admin/me", {
        headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      });
      if (!authorization.ok) return reject("Staff access could not be verified.", [401, 403].includes(authorization.status) ? authorization.status : 503);
      const profile = await authorization.json();
      if (!Array.isArray(profile.permissions) || !profile.permissions.includes("packages.read") || (section === "details" ? !profile.permissions.includes("packages.update") : !profile.permissions.some((permission: string) => ["packages.publish", "packages.archive"].includes(permission)))) {
        return reject("Package permission required.", 403);
      }

      body = await readBoundedBody(request.body, MAX_BYTES, 10000);
      if (length !== null && body.byteLength !== Number(length)) return reject("Incomplete request body.", 400);
    }

    const response = await fetch(`${base}/api/v1/admin/packages/${packageId}/${section}`, {
      method: request.method,
      headers: { ...headers, ...(mutation ? { "Content-Type": "application/json" } : {}) },
      body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20000),
    });
    if (response.ok) return Response.json(await response.json(), { status: response.status, headers: NO_STORE });
    if (response.status === 409) {
      const error = await response.json().catch(() => null);
      const safe = ["Details changed elsewhere. Refresh before saving.", "Only draft packages can be edited.", "Package status changed. Refresh before trying again.", "Invalid status transition."];
      return reject(safe.includes(error?.detail) ? error.detail : "Refresh the package and try again.", 409);
    }
    const messages: Record<number, string> = {
      400: "Invalid request.", 401: "Authentication required.", 403: "Access denied or MFA required.",
      404: "Package not found.", 408: "Request timed out.", 413: "Content is too large.",
      415: "JSON request required.", 422: "Check price ranges, discounted prices, dates and text limits.",
    };
    return messages[response.status]
      ? reject(messages[response.status], response.status)
      : reject("Package service unavailable.", 503);
  } catch (error) {
    if (error instanceof ProxyError) return reject(error.message, error.status);
    return reject("Package service unavailable.", 503);
  }
}
