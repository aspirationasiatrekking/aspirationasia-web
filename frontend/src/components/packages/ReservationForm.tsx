"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CalendarCheck, MessageCircle, UserRound } from "lucide-react";
import { siteConfig } from "@/config/site";
import TurnstileChallenge from "./TurnstileChallenge";

const input="mt-1 w-full rounded-md border border-slate-300 bg-white p-2 text-sm text-slate-800";
const empty={name:"",email:"",phone:"",country:"",message:""};
type Draft=typeof empty;
type Receipt={reference:string;date:string;people:number;expires:number};
type Pending={key:string;payload:string};
const siteKey=process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY??"";
function read<T>(storage:Storage,key:string):T|null{try{return JSON.parse(storage.getItem(key)??"null") as T|null;}catch{return null;}}
function write(storage:Storage,key:string,value:unknown){try{storage.setItem(key,JSON.stringify(value));}catch{/* storage may be unavailable */}}
function remove(storage:Storage,key:string){try{storage.removeItem(key);}catch{/* storage may be unavailable */}}
export default function ReservationForm({slug,date,people,validGroup,title}:{slug:string;date:string;people:number;validGroup:boolean;title:string}){
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[receipt,setReceipt]=useState<Receipt|null>(null),[ready,setReady]=useState(false);
  const [form,setForm]=useState<Draft>(empty),[token,setToken]=useState(""),[challenge,setChallenge]=useState(0);
  const pending=useRef<Pending|null>(null);
  const sending=useRef(false);
  const key="aspiration.reservation."+slug;
  useEffect(()=>{
    const timer=window.setTimeout(()=>{
      const saved=read<{form:Draft;open:boolean;pending:Pending|null;expires:number}>(sessionStorage,key);
      if(saved&&saved.expires>Date.now()&&saved.form){setForm({...empty,...saved.form});setOpen(saved.open);pending.current=saved.pending;}
      else remove(sessionStorage,key);
      const previous=read<Receipt>(localStorage,key+".receipt");
      if(previous&&previous.expires>Date.now()&&previous.reference)setReceipt(previous);
      else remove(localStorage,key+".receipt");
      setReady(true);
    },0);
    function sync(event:StorageEvent){
      if(event.key===key+".receipt"){const value=read<Receipt>(localStorage,key+".receipt");if(value&&value.expires>Date.now()){setReceipt(value);remove(sessionStorage,key);setForm(empty);pending.current=null;}}
    }
    window.addEventListener("storage",sync);
    return ()=>{window.clearTimeout(timer);window.removeEventListener("storage",sync);};
  },[key]);
  useEffect(()=>{
    if(!open||receipt)return;
    const controller=new AbortController();
    void fetch("/api/account",{cache:"no-store",signal:controller.signal}).then(async res=>{
      if(!res.ok)return;
      const data=await res.json();
      if(controller.signal.aborted)return;
      setForm(previous=>({...previous,name:previous.name||data.profile?.name||"",email:previous.email||data.email||"",phone:previous.phone||data.profile?.phone||"",country:previous.country||data.profile?.country||""}));
    }).catch(()=>{});
    return ()=>controller.abort();
  },[open,receipt]);
  useEffect(()=>{
    if(!ready||receipt)return;
    write(sessionStorage,key,{form,open,pending:pending.current,expires:Date.now()+24*60*60*1000});
  },[form,open,ready,receipt,key]);
  async function submit(e:FormEvent){
    e.preventDefault();if(sending.current||!ready||!date||!validGroup||receipt||siteKey&&!token)return;
    // Check again across tabs before transmitting.
    const existing=read<Receipt>(localStorage,key+".receipt");
    if(existing&&existing.expires>Date.now()){setReceipt(existing);return;}
    sending.current=true;setBusy(true);setError("");
    try{
      const fields={...form,slug,start_date:date,people};
      const payload=JSON.stringify(fields);
      const submission=pending.current&&pending.current.payload===payload?pending.current:{key:crypto.randomUUID(),payload};
      pending.current=submission;
      write(sessionStorage,key,{form,open,pending:submission,expires:Date.now()+24*60*60*1000});
      const res=await fetch("/api/reservations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...fields,submission_id:submission.key,turnstile_token:siteKey?token:null})});
      const data=await res.json();
      if(!res.ok)throw new Error(typeof data.detail==="string"?data.detail:"Unable to submit request.");
      const result={reference:data.reference as string,date,people,expires:Date.now()+24*60*60*1000};
      write(localStorage,key+".receipt",result);
      remove(sessionStorage,key);pending.current=null;setForm(empty);setReceipt(result);
    }catch(e){setError(e instanceof Error?e.message:"Unable to submit request.");}finally{setBusy(false);sending.current=false;setToken("");setChallenge(v=>v+1);}
  }
  if(!ready)return <p className="text-xs text-slate-500">Loading reservation…</p>;
  if(receipt){
    const message=`Hello Aspiration Asia, I want to enquire about my request ${receipt.reference} for ${title} on ${receipt.date}, ${receipt.people} travellers.`;
    return <div className="space-y-2"><div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"><strong>Request received</strong><p className="mt-1">{receipt.date} · {receipt.people} travellers</p><p className="mt-1">Reference: <span className="break-all font-mono text-xs">{receipt.reference}</span></p><p className="mt-1 text-xs">Our team will contact you. To change dates, contact us rather than sending another request.</p></div>
      <a href={siteConfig.contact.whatsapp.href+"?text="+encodeURIComponent(message)} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-lg bg-sky-800 px-3 py-2.5 text-sm font-semibold text-white"><MessageCircle size={18}/>Enquire on WhatsApp</a>
      <Link href="/account" className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-sky-900"><UserRound size={18}/>Log in / My account</Link>
    </div>;
  }
  return <div>
    <button type="button" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#12375d] px-3 py-2.5 text-sm font-semibold text-white hover:bg-sky-900 disabled:opacity-50" onClick={()=>setOpen(v=>!v)}><CalendarCheck size={18}/>{open?"Close reservation form":"Request reservation"}</button>
    {(!date||!validGroup)&&<p className="mt-1 text-xs text-slate-500">Choose a travel date and valid group size before sending.</p>}
    {open&&<form onSubmit={submit} className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs font-medium text-slate-700">{date||"Select date"} · {validGroup?people:"—"} travellers</p>
      <fieldset disabled={busy} className="space-y-2">
        {(["name","email","phone","country"] as const).map(field=><label key={field} className="block text-xs font-medium text-slate-700">{{name:"Full name *",email:"Email *",phone:"Contact number *",country:"Nationality *"}[field]}<input type={field==="email"?"email":field==="phone"?"tel":"text"} autoComplete={{name:"name",email:"email",phone:"tel",country:"country-name"}[field]} required minLength={field==="phone"?7:field==="country"?2:1} maxLength={{name:120,email:254,phone:50,country:100}[field]} className={input} value={form[field]} onChange={e=>setForm({...form,[field]:e.target.value})}/></label>)}
        <label className="block text-xs font-medium text-slate-700">Message (optional)<textarea rows={3} maxLength={2000} className={input} value={form.message} onChange={e=>setForm({...form,message:e.target.value})}/></label>
        <label className="flex items-start gap-2 text-xs leading-5 text-slate-600"><input type="checkbox" required className="mt-1"/>I agree to be contacted about this reservation request.</label>
      </fieldset>
      {siteKey&&<TurnstileChallenge key={challenge} siteKey={siteKey} onToken={setToken}/>}
      {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
      <button type="submit" disabled={!date||!validGroup||busy||!!siteKey&&!token} className="w-full rounded-md bg-sky-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?"Sending…":"Send request"}</button>
      <button type="button" disabled={busy} onClick={()=>{pending.current=null;setForm(empty);remove(sessionStorage,key);}} className="text-xs text-slate-600 underline">Clear saved draft</button>
      <p className="text-xs leading-5 text-slate-500">Availability and final price are confirmed by our team. No payment is collected.</p>
    </form>}
    <Link href="/account" className="mt-2 block text-center text-xs text-blue-800 underline">Already have an account? Sign in</Link>
  </div>;
}
