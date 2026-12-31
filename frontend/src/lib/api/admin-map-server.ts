import "server-only";
import { MAX_IMAGE_UPLOAD_BYTES } from "@/lib/image-upload";
import { createClient } from "@/lib/supabase/server";
import { ProxyError, readBoundedBody } from "./admin-gallery-server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "private, no-store" };
const formats = new Set(["image/jpeg", "image/png", "image/webp", "application/octet-stream"]);
const safeConflicts = new Set([
  "Only draft packages can be edited.",
  "Trip map changed elsewhere. Refresh and try again.",
]);

function reject(detail: string, status: number) {
  return Response.json({ detail }, { status, headers });
}

function routeKind(method: string, parts: string[]) {
  if (parts.length === 0 && method === "GET") return "json";
  if (parts.length === 0 && method === "POST") return "upload";
  if (!parts[0] || !UUID.test(parts[0])) return null;
  if (parts.length === 1 && ["PATCH", "DELETE"].includes(method)) return "json";
  if (parts.length === 2 && parts[1] === "file" && method === "GET") return "file";
  return null;
}

export async function mapRequest(request: Request, packageId: string, parts: string[]) {
  const method = request.method;
  const kind = routeKind(method, parts);
  if (!UUID.test(packageId) || !kind) return reject("Invalid trip map route.", 404);
  const search = new URL(request.url).searchParams;
  const expected = search.getAll("expected_id");
  if ([...search.keys()].some(key => key !== "expected_id") || expected.length > 1 ||
      (expected.length === 1 && (kind !== "upload" || !UUID.test(expected[0])))) {
    return reject("Invalid map query.", 400);
  }
  const mutation = method !== "GET";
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
    const authHeaders = { Authorization: `Bearer ${token}`, Accept: "application/json" };
    let body: ArrayBuffer | undefined;
    let contentType: string | undefined;
    if (mutation && method !== "DELETE") {
      contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
      if ((request.headers.get("content-encoding") ?? "identity").toLowerCase() !== "identity") {
        return reject("Encoded request bodies are not supported.", 415);
      }
      if (kind === "upload" ? !formats.has(contentType ?? "") : contentType !== "application/json") {
        return reject("Unsupported request format.", 415);
      }
      const limit = kind === "upload" ? MAX_IMAGE_UPLOAD_BYTES : 16 * 1024;
      const rawLength = request.headers.get("content-length");
      if (rawLength !== null && !/^\d{1,16}$/.test(rawLength)) return reject("Invalid content length.", 400);
      if (rawLength !== null && Number(rawLength) > limit) return reject("Request is too large.", 413);
      // Authorize before buffering either image or rich text.
      const authorization = await fetch(`${base}/api/v1/admin/me`, {
        headers: authHeaders, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      });
      if (!authorization.ok) return reject("Staff access could not be verified.", [401,403].includes(authorization.status) ? authorization.status : 503);
      const profile = await authorization.json();
      if (!Array.isArray(profile.permissions) || !profile.permissions.includes("packages.read") || !profile.permissions.includes("packages.update")) {
        return reject("Package update permission required.", 403);
      }
      body = await readBoundedBody(request.body, limit, kind === "upload" ? 60000 : 10000);
      if (!body.byteLength || (rawLength !== null && body.byteLength !== Number(rawLength))) return reject("Incomplete request body.", 400);
    }
    const path = `/api/v1/admin/packages/${packageId}/map${parts.length ? "/" + parts.join("/") : ""}`;
    const upstream = await fetch(base + path + (expected[0] ? "?expected_id=" + expected[0] : ""), {
      method, body, cache: "no-store", redirect: "error",
      headers: { ...authHeaders, Accept: kind === "file" ? "image/webp" : "application/json", ...(contentType ? { "Content-Type": contentType } : {}) },
      signal: AbortSignal.timeout(kind === "upload" ? 120000 : 60000),
    });
    if (!upstream.ok) {
      const status = upstream.status;
      if (status === 409) {
        const conflict = await upstream.json().catch(() => null);
        return reject(safeConflicts.has(conflict?.detail) ? conflict.detail : "Trip map cannot be modified. Refresh and try again.", 409);
      }
      const messages: Record<number, string> = { 400: "Invalid request.", 401: "Invalid or expired session.", 403: "Access denied or MFA required.", 404: "Trip map or image not found.", 408: "Request timed out.", 413: "Request is too large.", 415: "Unsupported file type.", 422: kind === "upload" ? "Invalid image or image exceeds processing limits." : "Please check the submitted information." };
      return messages[status] ? reject(messages[status], status) : reject("Trip map service unavailable. Please try again.", 503);
    }
    if (upstream.status === 204) return new Response(null, { status: 204, headers });
    if (kind === "file") {
      if (upstream.headers.get("content-type") !== "image/webp") return reject("Invalid image response.", 502);
      const image = await readBoundedBody(upstream.body, 4 * 1024 * 1024, 20000);
      if (!image.byteLength) return reject("Empty image response.", 502);
      return new Response(image, { headers: { ...headers, "Content-Type": "image/webp", "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff" } });
    }
    return Response.json(await upstream.json(), { status: upstream.status, headers });
  } catch (error) {
    if (error instanceof ProxyError) return reject(error.message, error.status);
    return reject("Trip map service unavailable.", 503);
  }
}
