import { connection } from "next/server";
import { createCustomerServerClient } from "@/lib/supabase/customer-server";
import { forward,jsonBody } from "@/lib/api/operations-server";
import { ProxyError } from "@/lib/api/admin-gallery-server";
const reject=(detail:string,status:number)=>Response.json({detail},{status,headers:{"Cache-Control":"private, no-store"}});
async function handle(request:Request){
  await connection();
  try{
    const base=process.env.API_BASE_URL?.replace(/\/+$/,"");
    if(!base)return reject("Customer account unavailable.",503);
    const {data,error}=await (await createCustomerServerClient()).auth.getSession();
    if(error||!data.session?.access_token)return reject("Sign in to continue.",401);
    return await forward(base+"/account",request.method,request.method==="PUT"?await jsonBody(request):undefined,data.session.access_token);
  }catch(e){return e instanceof ProxyError?reject(e.message,e.status):reject("Account service unavailable.",503);}
}
export const GET=handle;
export const PUT=handle;
