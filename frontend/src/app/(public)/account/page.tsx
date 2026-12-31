import type { Metadata } from "next";
import CustomerAccount from "@/components/account/CustomerAccount";
export const metadata:Metadata={title:"My travel account",robots:{index:false,follow:false}};
export default function Page(){return <CustomerAccount/>;}
