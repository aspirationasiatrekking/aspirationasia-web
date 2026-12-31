import "server-only";
import { createClient } from "@/lib/supabase/server";
import { ProxyError, readBoundedBody } from "./admin-gallery-server";

const headers = {"Cache-Control":"private, no-store"};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const lists=new Set(["employees","customers","bookings","requests","capacity","summary"]);
const reject=(detail:string,status:number)=>Response.json({detail},{status,headers});

function allowed(parts:string[],method:string) {
  if(parts.length===2 && parts[0]==="super-admin") {
    return (parts[1]==="eligibility" && method==="GET") ||
      (parts[1]==="assign" && method==="POST");
  }
  if(parts.length===1 && lists.has(parts[0])) return method==="GET" ||
    (method==="POST" && ["employees","customers","bookings"].includes(parts[0])) ||
    (method==="PUT" && parts[0]==="capacity");
  if(parts.length===2 && ["employees","customers","bookings","requests"].includes(parts[0]) && uuid.test(parts[1])) return method==="PUT";
  return parts.length===3 && parts[0]==="bookings" && uuid.test(parts[1]) && parts[2]==="quote" && method==="PUT";
}

export async function jsonBody(request:Request) {
  if(request.headers.get("origin")!==process.env.ADMIN_APP_ORIGIN || !process.env.ADMIN_APP_ORIGIN) throw new ProxyError("Request origin not allowed.",403);
  if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json" ||
     (request.headers.get("content-encoding")??"identity").toLowerCase()!=="identity") throw new ProxyError("JSON request required.",415);
  return readBoundedBody(request.body,16384,10000);
}

export async function forward(url:string,method:string,body:ArrayBuffer|undefined,token?:string) {
  const upstream=await fetch(url,{method,body,headers:{Accept:"application/json",...(body?{"Content-Type":"application/json"}:{}),...(token?{Authorization:"Bearer "+token}:{})},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000)});
  if(!upstream.ok){
    const data=await upstream.json().catch(()=>null);
    const known=[400,401,403,404,408,409,413,415,422,429,503];
    return reject(known.includes(upstream.status)&&typeof data?.detail==="string"?data.detail.slice(0,300):"Operations service unavailable.",known.includes(upstream.status)?upstream.status:503);
  }
  return Response.json(await upstream.json(),{status:upstream.status,headers});
}

export async function adminOperations(request:Request,parts:string[]) {
  if(!allowed(parts,request.method))return reject("Invalid operations route.",404);
  const params=new URL(request.url).searchParams;
  const clean=new URLSearchParams();
  for(const [key,value] of params) {
    if(request.method!=="GET"||parts.length!==1||!["limit","offset","search","status","customer_id","package_id"].includes(key)||value.length>200||clean.has(key))return reject("Invalid query.",400);
    clean.set(key,value);
  }
  try{
    const {data,error}=await (await createClient()).auth.getSession();
    if(error||!data.session?.access_token)return reject("Authentication required.",401);
    const base=process.env.ADMIN_API_BASE_URL?.replace(/\/+$/,"");
    if(!base)return reject("Operations API not configured.",503);
    const body=request.method==="GET"?undefined:await jsonBody(request);
    return await forward(base+"/api/v1/admin/operations/"+parts.join("/")+(clean.size?"?"+clean.toString():""),request.method,body,data.session.access_token);
  }catch(error){return error instanceof ProxyError?reject(error.message,error.status):reject("Operations service unavailable.",503);}
}

export async function publicReservation(request:Request) {
  try{
    const base=process.env.API_BASE_URL?.replace(/\/+$/,"");
    if(!base)return reject("Reservations temporarily unavailable.",503);
    return await forward(base+"/reservations","POST",await jsonBody(request));
  }catch(error){return error instanceof ProxyError?reject(error.message,error.status):reject("Reservations temporarily unavailable.",503);}
}
