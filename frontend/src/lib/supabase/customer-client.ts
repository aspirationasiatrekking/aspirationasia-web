"use client";
import { createBrowserClient } from "@supabase/ssr";
let customerClient: ReturnType<typeof createBrowserClient> | undefined;

export function createCustomerClient() {
  if (customerClient) return customerClient;
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)throw new Error("Customer authentication unavailable.");
  customerClient=createBrowserClient(url,key,{cookieOptions:{name:"aspiration-customer-auth"},isSingleton:false});
  return customerClient;
}
