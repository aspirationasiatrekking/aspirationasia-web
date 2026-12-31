"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { panel, secondary } from "@/components/admin/admin-ui";
import type { Page } from "@/types/operations";

export const input="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none disabled:opacity-50";
export const cell="px-4 py-3 align-top text-sm";
export const base="/api/admin/operations/";
export async function request<T>(path:string,method="GET",value?:unknown,signal?:AbortSignal):Promise<T>{
  const res=await fetch(base+path,{method,cache:"no-store",signal,...(value!==undefined?{headers:{"Content-Type":"application/json"},body:JSON.stringify(value)}:{})});
  if(res.status===401){window.location.replace("/admin/login");throw new Error("Session expired.");}
  const data=await res.json();
  if(!res.ok)throw new Error(typeof data.detail==="string"?data.detail:"Operation failed.");
  return data as T;
}
export function useList<T>(path:string,revision:number,enabled=true){
  const [data,setData]=useState<Page<T>|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  useEffect(()=>{
    if(!enabled)return;
    const controller=new AbortController();
    const timer=setTimeout(()=>{
      setLoading(true);setError("");setData(null);
      void request<Page<T>>(path,"GET",undefined,controller.signal).then(value=>{if(!controller.signal.aborted)setData(value);}).catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    },120);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[path,revision,enabled]);
  return {data,error,loading};
}
export function Field({label,children}:{label:string;children:ReactNode}){
  return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>;
}
export function SearchBox({value,onChange,placeholder="Search records"}:{value:string;onChange:(v:string)=>void;placeholder?:string}){
  return <div className="relative max-w-md flex-1"><Search size={17} className="absolute left-3 top-3 text-slate-400"/><input aria-label={placeholder} placeholder={placeholder} className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm" value={value} onChange={e=>onChange(e.target.value)}/></div>;
}
export function Status({value}:{value:string}){
  const color=["active","confirmed","completed","accepted"].includes(value)?"bg-emerald-50 text-emerald-800":["disabled","cancelled","declined"].includes(value)?"bg-slate-100 text-slate-600":"bg-amber-50 text-amber-800";
  return <span className={"inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium capitalize "+color}>{value.replaceAll("_"," ")}</span>;
}
export function Table({columns,children,empty,loading}:{columns:string[];children:ReactNode;empty:boolean;loading:boolean}){
  return <div className={panel+" overflow-hidden"}><div className="overflow-x-auto"><table className="w-full text-left"><thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500"><tr>{columns.map(col=><th key={col} scope="col" className="whitespace-nowrap px-4 py-3">{col}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{children}{empty&&<tr><td colSpan={columns.length} className="p-8 text-center text-sm text-slate-500">{loading?"Loading…":"No records found."}</td></tr>}</tbody></table></div></div>;
}
export function Pagination({data,offset,setOffset}:{data:Page<unknown>|null;offset:number;setOffset:(n:number)=>void}){
  return <div className="mt-4 flex items-center justify-between gap-3 text-sm text-slate-500"><span>{data? data.total===0?"0 records":`${offset+1}–${Math.min(offset+data.limit,data.total)} of ${data.total}`:"—"}</span><div className="flex gap-2"><button className={secondary} disabled={offset===0} onClick={()=>setOffset(Math.max(0,offset-50))}><ChevronLeft size={16}/>Prev</button><button className={secondary} disabled={!data||offset+data.limit>=data.total} onClick={()=>setOffset(offset+50)}>Next<ChevronRight size={16}/></button></div></div>;
}
export function Editor({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
  return <section className={panel+" mb-5 p-5"}><header className="mb-5 flex items-center justify-between gap-3"><h2 className="font-semibold text-slate-900">{title}</h2><button type="button" aria-label="Close editor" className={secondary} onClick={onClose}><X size={16}/></button></header>{children}</section>;
}
export function Feedback({error,notice}:{error:string;notice?:string}){
  return <>{error&&<p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}</>;
}
export function money(currency:string,minor:number|null){
  return minor===null?"Quote required":new Intl.NumberFormat("en",{style:"currency",currency}).format(minor/100);
}
