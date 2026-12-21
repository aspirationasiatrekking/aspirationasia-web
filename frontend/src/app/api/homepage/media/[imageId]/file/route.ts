import { connection } from "next/server";
import { readBoundedBody } from "@/lib/api/admin-gallery-server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = {"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};

export async function GET(_request: Request, context: {params: Promise<{imageId:string}>}) {
  await connection();
  const {imageId} = await context.params;
  if (!UUID.test(imageId)) return new Response(null,{status:404,headers});
  try {
    const base = process.env.API_BASE_URL?.replace(/\/+$/, "");
    if (!base) return new Response(null,{status:503,headers});
    const response = await fetch(`${base}/homepage/media/${imageId}/file`, {cache:"no-store",redirect:"error",signal:AbortSignal.timeout(30000)});
    if (!response.ok) return new Response(null,{status:response.status === 404 ? 404 : 503,headers});
    if (response.headers.get("content-type") !== "image/webp") return new Response(null,{status:502,headers});
    const body = await readBoundedBody(response.body,4*1024*1024,20000);
    if (!body.byteLength) return new Response(null,{status:502,headers});
    return new Response(body,{headers:{...headers,"Content-Type":"image/webp","Content-Disposition":"inline"}});
  } catch {
    return new Response(null,{status:503,headers});
  }
}
