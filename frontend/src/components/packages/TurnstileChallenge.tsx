"use client";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type Widget = {
  render: (element:HTMLDivElement,options:{"sitekey":string;action:string;callback:(token:string)=>void;"expired-callback":()=>void;"error-callback":()=>void})=>string;
  remove:(id:string)=>void;
};
function widget(){return (window as Window & {turnstile?:Widget}).turnstile;}
export default function TurnstileChallenge({siteKey,onToken}:{siteKey:string;onToken:(token:string)=>void}){
  const node=useRef<HTMLDivElement>(null);
  const [ready,setReady]=useState(false),[error,setError]=useState(false);
  useEffect(()=>{
    const api=widget();
    if(!ready||!api||!node.current)return;
    const id=api.render(node.current,{sitekey:siteKey,action:"reservation",callback:token=>{onToken(token);setError(false);},"expired-callback":()=>onToken(""),"error-callback":()=>{onToken("");setError(true);}});
    return ()=>api.remove(id);
  },[ready,siteKey,onToken]);
  return <><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={()=>setReady(true)} onError={()=>setError(true)}/><div ref={node} className="min-h-16 overflow-auto"/>{error&&<p role="alert" className="text-xs text-red-700">Verification unavailable. Reload or use WhatsApp.</p>}</>;
}
