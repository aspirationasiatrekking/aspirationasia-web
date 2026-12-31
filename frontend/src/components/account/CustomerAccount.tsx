"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { CalendarDays, ClipboardList, UserRound } from "lucide-react";
import { createCustomerClient } from "@/lib/supabase/customer-client";

type Profile={name:string;phone:string;country:string};
type History={id:string;package_title:string;start_date:string;end_date?:string;people:number;status:string;created_at:string;currency?:string;unit_minor?:number|null};
type Account={email:string;profile:Profile|null;requests:History[];bookings:History[]};
const blank:Profile={name:"",phone:"",country:""};
const input="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900";
const button="rounded-lg bg-[#12375d] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50";
const panel="rounded-xl border border-slate-200 bg-white p-5 shadow-sm";

function HistoryList({items,booking}:{items:History[];booking:boolean}){
  if(!items.length)return <p className="mt-3 text-sm text-slate-500">No {booking?"bookings":"requests"} yet.</p>;
  return <div className="mt-4 divide-y divide-slate-100">{items.map(row=><article key={row.id} className="flex flex-wrap justify-between gap-3 py-4">
    <div><h3 className="font-semibold text-slate-900">{row.package_title}</h3><p className="mt-1 text-sm text-slate-600">{row.start_date}{row.end_date?" – "+row.end_date:""} · {row.people} travellers</p><p className="mt-1 text-xs text-slate-500">Reference: {row.id.slice(0,8).toUpperCase()}</p></div>
    <div className="text-right"><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium capitalize text-blue-900">{row.status.replaceAll("_"," ")}</span>{booking&&row.unit_minor!=null&&row.currency&&<p className="mt-2 text-sm font-semibold">{new Intl.NumberFormat("en",{style:"currency",currency:row.currency}).format(row.unit_minor*row.people/100)}</p>}</div>
  </article>)}</div>;
}

export default function CustomerAccount(){
  const [mode,setMode]=useState<"login"|"signup">("login"),[email,setEmail]=useState(""),[password,setPassword]=useState("");
  const [data,setData]=useState<Account|null>(null),[profile,setProfile]=useState<Profile>(blank);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  async function load(signal?:AbortSignal){
    const res=await fetch("/api/account",{cache:"no-store",signal});
    if(signal?.aborted)return;
    if(res.status===401){setData(null);return;}
    const result=await res.json();
    if(!res.ok)throw new Error(result.detail||"Unable to load account.");
    setData(result as Account);setProfile(result.profile??blank);setError("");
  }
  useEffect(()=>{
    const controller=new AbortController();
    const timer=window.setTimeout(()=>{
      if(new URLSearchParams(window.location.search).get("confirmation")==="failed")setNotice("Email confirmation could not open a session. If you verified your email, sign in below.");
      void load(controller.signal).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Account unavailable.");}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    },0);
    return ()=>{window.clearTimeout(timer);controller.abort();};
  },[]);
  async function authenticate(event:FormEvent){
    event.preventDefault();if(busy)return;setBusy(true);setError("");setNotice("");
    try{
      const auth=createCustomerClient().auth;
      if(mode==="signup"){
        const {error:authError}=await auth.signUp({email,password,options:{emailRedirectTo:window.location.origin+"/account/callback"}});
        if(authError)throw authError;
        setNotice("If registration is available, check your email and confirm your account before signing in.");
        setMode("login");setPassword("");
      }else{
        const {error:authError}=await auth.signInWithPassword({email,password});
        if(authError)throw authError;
        setPassword("");await load();
      }
    }catch{setError(mode==="signup"?"Account creation unavailable. Please check email confirmation or contact support.":"Unable to sign in or load your verified customer account.");}finally{setBusy(false);}
  }
  async function logout(){
    setBusy(true);setError("");setNotice("");
    try{const {error:authError}=await createCustomerClient().auth.signOut({scope:"local"});if(authError)throw authError;setData(null);setProfile(blank);setPassword("");}
    catch{setError("Unable to sign out. Try again.");}finally{setBusy(false);}
  }
  async function save(event:FormEvent){
    event.preventDefault();if(busy)return;setBusy(true);setError("");setNotice("");
    try{const res=await fetch("/api/account",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(profile)});const result=await res.json();if(!res.ok)throw new Error(result.detail||"Unable to save.");await load();setNotice("Your travel details have been saved.");}
    catch(e){setError(e instanceof Error?e.message:"Unable to save.");}finally{setBusy(false);}
  }
  return <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
    <header className="mb-6"><h1 className="text-3xl font-bold text-slate-900">My travel account</h1><p className="mt-2 text-slate-600">Manage your contact details and follow your reservations.</p></header>
    {error&&<p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice&&<p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {loading?<p className="text-slate-500">Loading your account…</p>:!data?<section className={panel+" max-w-lg"}>
      <h2 className="text-xl font-semibold">{mode==="login"?"Customer sign in":"Create a customer account"}</h2>
      <p className="mt-2 text-sm text-slate-600">Use the same email address you entered on your reservation. Staff accounts must use staff sign-in.</p>
      <form onSubmit={authenticate} className="mt-5 space-y-4">
        <label className="block text-sm font-medium">Email<input required type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} className={input}/></label>
        <label className="block text-sm font-medium">Password<input required type="password" minLength={mode==="signup"?12:1} maxLength={128} autoComplete={mode==="signup"?"new-password":"current-password"} value={password} onChange={e=>setPassword(e.target.value)} className={input}/></label>
        <button className={button+" w-full"} disabled={busy}>{busy?"Please wait…":mode==="login"?"Sign in":"Create account"}</button>
      </form>
      <div className="mt-4 flex flex-wrap gap-3 text-sm"><button type="button" className="text-blue-800 underline" disabled={busy} onClick={()=>{setMode(mode==="login"?"signup":"login");setError("");setNotice("");setPassword("");}}>{mode==="login"?"Create an account":"Already have an account? Sign in"}</button><button type="button" className="text-slate-500 underline" onClick={logout} disabled={busy}>Clear customer session</button></div>
    </section>:<>
      <div className="mb-5 flex flex-wrap justify-between gap-3 rounded-xl bg-blue-50 p-4 text-sm"><span>Signed in as <strong>{data.email}</strong></span><button className="font-semibold text-blue-800 underline" disabled={busy} onClick={logout}>Sign out</button></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.5fr]">
        <section className={panel}><h2 className="flex items-center gap-2 text-lg font-semibold"><UserRound size={20}/>Travel details</h2><p className="mt-2 text-sm text-slate-500">Saved details can prefill future reservation forms. This does not change records already reviewed by staff.</p>
          <form onSubmit={save} className="mt-4 space-y-3">
            {(["name","phone","country"] as const).map(field=><label key={field} className="block text-sm font-medium">{{name:"Full name",phone:"Contact number",country:"Nationality"}[field]}<input required type={field==="phone"?"tel":"text"} maxLength={field==="phone"?50:field==="name"?120:100} minLength={field==="phone"?7:field==="country"?2:1} className={input} value={profile[field]} onChange={e=>setProfile({...profile,[field]:e.target.value})}/></label>)}
            <button disabled={busy} className={button}>{busy?"Saving…":"Save details"}</button>
          </form>
        </section>
        <div className="space-y-5"><section className={panel}><h2 className="flex items-center gap-2 text-lg font-semibold"><CalendarDays size={20}/>Booking history</h2><HistoryList items={data.bookings} booking={true}/></section><section className={panel}><h2 className="flex items-center gap-2 text-lg font-semibold"><ClipboardList size={20}/>Reservation requests</h2><HistoryList items={data.requests} booking={false}/></section></div>
      </div>
      <Link href="/trips" className="mt-6 inline-block font-medium text-blue-800 underline">Explore more trips</Link>
    </>}
  </main>;
}
