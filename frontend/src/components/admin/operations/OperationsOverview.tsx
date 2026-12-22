"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, ClipboardList, UsersRound } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminContext";
import { panel } from "@/components/admin/admin-ui";
import type { Summary } from "@/types/operations";
import { request } from "./shared";

export default function OperationsOverview(){
  const staff=useAdmin();
  const canRead=staff.permissions.includes("customers.read")||staff.permissions.includes("bookings.read");
  const [data,setData]=useState<Summary|null>(null),[error,setError]=useState("");
  useEffect(()=>{
    if(!canRead)return;
    const controller=new AbortController();
    void request<Summary>("summary","GET",undefined,controller.signal).then(value=>{if(!controller.signal.aborted)setData(value);}).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[canRead]);
  if(!canRead)return null;
  const metrics=[
    {title:"Customers",value:data?.customers,icon:UsersRound,href:"/admin/customers",show:staff.permissions.includes("customers.read")},
    {title:"Pending bookings",value:data?.statuses?data.statuses.pending??0:undefined,icon:CalendarDays,href:"/admin/bookings",show:staff.permissions.includes("bookings.read")},
    {title:"Confirmed bookings",value:data?.statuses?data.statuses.confirmed??0:undefined,icon:CalendarDays,href:"/admin/bookings",show:staff.permissions.includes("bookings.read")},
    {title:"New website requests",value:data?.pending_requests,icon:ClipboardList,href:"/admin/bookings",show:staff.permissions.includes("bookings.read")},
  ];
  return <section className="mt-5 space-y-4"><h2 className="font-semibold text-slate-900">Reservations & customers</h2>{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">{metrics.filter(m=>m.show).map(({title,value,icon:Icon,href})=><Link key={title} href={href} className={panel+" p-5 hover:border-blue-300"}><div className="flex items-center justify-between gap-3 text-sm text-slate-600">{title}<Icon size={21} className="text-blue-700"/></div><p className="mt-2 text-3xl font-semibold tabular-nums">{value??"—"}</p></Link>)}</div>
    {staff.permissions.includes("bookings.read")&&<div className={panel+" p-5"}><h3 className="font-semibold">Top packages by non-cancelled confirmed bookings</h3>{data?.top_packages?.length?<div className="mt-3 divide-y divide-slate-100">{data.top_packages.map(item=><div key={item.title} className="flex justify-between gap-3 py-2 text-sm"><span>{item.title}</span><strong>{item.count}</strong></div>)}</div>:<p className="mt-3 text-sm text-slate-500">{data?"No confirmed bookings yet.":"Loading booking rankings…"}</p>}</div>}
  </section>;
}
