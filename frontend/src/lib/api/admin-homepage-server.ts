import "server-only";
import { MAX_IMAGE_UPLOAD_BYTES } from "@/lib/image-upload";
import { createClient } from "@/lib/supabase/server";
import { ProxyError, readBoundedBody } from "./admin-gallery-server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "private, no-store" };
const formats = new Set(["image/jpeg", "image/png", "image/webp", "application/octet-stream"]);

function reject(detail: string, status: number) {
  return Response.json({ detail }, { status, headers });
}
function kindFor(method: string, parts: string[]) {
  if (parts.length === 0 && ["GET", "PUT"].includes(method)) return "json";
  if (parts.length === 1 && ["publish", "discard"].includes(parts[0]) && method === "POST") return "json";
  if (parts.length === 1 && parts[0] === "media") return method === "POST" ? "upload" : method === "GET" ? "json" : null;
  if (parts[0] === "media" && parts[1] && UUID.test(parts[1])) {
    if (parts.length === 2 && method === "DELETE") return "delete";
    if (parts.length === 3 && parts[2] === "file" && method === "GET") return "file";
  }
  return null;
}

export async function homepageRequest(request: Request, parts: string[]) {
  const method = request.method;
  const kind = kindFor(method, parts);
  if (!kind || new URL(request.url).search) return reject("Invalid homepage route.", 404);
  const mutation = method !== "GET";
  if (mutation && (!process.env.ADMIN_APP_ORIGIN || request.headers.get("origin") !== process.env.ADMIN_APP_ORIGIN)) return reject("Request origin not allowed.", 403);
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (error || !token) return reject("Authentication required.", 401);
    const base = process.env.ADMIN_API_BASE_URL?.replace(/\/+$/, "");
    if (!base) return reject("Admin API configuration missing.", 503);
    const auth = { Authorization: `Bearer ${token}`, Accept: "application/json" };
    let body: ArrayBuffer | undefined;
    let type: string | undefined;
    if (mutation) {
      const verified = await fetch(base + "/api/v1/admin/me", { headers: auth, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
      if (!verified.ok) return reject("Staff access could not be verified.", [401,403].includes(verified.status) ? verified.status : 503);
      const profile = await verified.json();
      const permission = parts[0] === "publish" ? "homepage.publish" : "homepage.manage";
      if (!Array.isArray(profile.permissions) || !profile.permissions.includes("homepage.read") || !profile.permissions.includes(permission)) return reject("Homepage permission required.", 403);
      if (kind !== "delete") {
        type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
        if ((request.headers.get("content-encoding") ?? "identity").toLowerCase() !== "identity" ||
            (kind === "upload" ? !formats.has(type ?? "") : type !== "application/json")) return reject("Unsupported request format.", 415);
        const limit = kind === "upload" ? MAX_IMAGE_UPLOAD_BYTES : 262144;
        const size = request.headers.get("content-length");
        if (size !== null && !/^\d{1,16}$/.test(size)) return reject("Invalid content length.", 400);
        if (size !== null && Number(size) > limit) return reject("Request is too large.", 413);
        body = await readBoundedBody(request.body, limit, kind === "upload" ? 60000 : 10000);
        if (!body.byteLength || (size !== null && body.byteLength !== Number(size))) return reject("Incomplete request.", 400);
      }
    }
    const path = "/api/v1/admin/homepage" + (parts.length ? "/" + parts.join("/") : "");
    const upstream = await fetch(base + path, {
      method, body, cache: "no-store", redirect: "error",
      headers: {...auth, Accept: kind === "file" ? "image/webp" : "application/json", ...(type ? {"Content-Type": type} : {})},
      signal: AbortSignal.timeout(kind === "upload" ? 120000 : 60000),
    });
    if (!upstream.ok) {
      const status = upstream.status;
      if ([409, 422].includes(status)) {
        const err = await upstream.json().catch(() => null);
        return reject(typeof err?.detail === "string" ? err.detail.slice(0,500) : "Check your homepage input.", status);
      }
      const messages: Record<number,string> = {400:"Invalid request.",401:"Authentication required.",403:"Homepage permission required.",404:"Image not found.",408:"Request timed out.",413:"Request too large.",415:"Unsupported format."};
      return messages[status] ? reject(messages[status],status) : reject("Homepage service unavailable.",503);
    }
    if (upstream.status === 204) return new Response(null,{status:204,headers});
    if (kind === "file") {
      if (upstream.headers.get("content-type") !== "image/webp") return reject("Invalid image response.",502);
      const image = await readBoundedBody(upstream.body,4*1024*1024,20000);
      if (!image.byteLength) return reject("Empty image response.",502);
      return new Response(image,{headers:{...headers,"Content-Type":"image/webp","Content-Disposition":"inline","X-Content-Type-Options":"nosniff"}});
    }
    return Response.json(await upstream.json(),{status:upstream.status,headers});
  } catch (error) {
    if (error instanceof ProxyError) return reject(error.message,error.status);
    return reject("Homepage service unavailable.",503);
  }
}
