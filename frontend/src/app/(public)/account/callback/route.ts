import { connection, NextResponse } from "next/server";
import { createCustomerServerClient } from "@/lib/supabase/customer-server";
export async function GET(request:Request){
  await connection();
  const url=new URL(request.url);
  const code=url.searchParams.get("code");
  const base=process.env.ADMIN_APP_ORIGIN;
  if(!base)return new Response("Account unavailable.",{status:503});
  const destination=new URL("/account",base);
  try{
    if(!code)throw new Error("Missing code");
    const {error}=await (await createCustomerServerClient()).auth.exchangeCodeForSession(code);
    if(error)throw error;
  }catch{destination.searchParams.set("confirmation","failed");}
  const result=NextResponse.redirect(destination);
  result.headers.set("Cache-Control","private, no-store");
  return result;
}
