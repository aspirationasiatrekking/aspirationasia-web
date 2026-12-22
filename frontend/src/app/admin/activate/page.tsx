import { Suspense } from "react";
import type { Metadata } from "next";
import ActivateClient from "./ActivateClient";
export const metadata:Metadata={title:"Activate staff account",referrer:"no-referrer",robots:{index:false,follow:false}};
export const instant=false;
export default function Page(){return <Suspense fallback={<p className="p-8">Loading invitation…</p>}><ActivateClient/></Suspense>;}
