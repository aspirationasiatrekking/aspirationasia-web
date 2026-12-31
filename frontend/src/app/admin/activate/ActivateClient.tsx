"use client";
import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function ActivateClient(){
  const token=useSearchParams().get("token_hash");
  const [password,setPassword]=useState(""),[confirm,setConfirm]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[done,setDone]=useState(false);
  async function submit(e:FormEvent){
    e.preventDefault();if(!token||busy)return;
    if(password.length<12||password!==confirm){setError("Use at least 12 characters and matching passwords.");return;}
    setBusy(true);setError("");
    const supabase=createClient();
    try{
      const verified=await supabase.auth.verifyOtp({token_hash:token,type:"invite"});
      if(verified.error||!verified.data.user||!verified.data.session){setError("Invitation invalid or expired. Ask your administrator for a new invitation.");return;}
      const current=await supabase.auth.getUser();
      if(current.error||current.data.user?.id!==verified.data.user.id){setError("Invitation could not be verified. Retry in a private window.");return;}
      const result=await supabase.auth.updateUser({password});
      if(result.error){setError("Password setup failed. Ask your administrator for a password recovery link.");return;}
      await supabase.auth.signOut({scope:"local"});
      window.history.replaceState(null,"","/admin/activate");
      setPassword("");setConfirm("");setDone(true);
    }catch{setError("Account activation unavailable.");}finally{setBusy(false);}
  }
  return <main className="mx-auto max-w-md px-4 py-16"><div className="rounded-xl border border-slate-200 bg-white p-7 shadow-sm"><h1 className="text-2xl font-bold text-primary">Activate staff account</h1>
    {done?<><p role="status" className="mt-4 text-sm text-emerald-800">Password set. Ask your administrator to link your verified email and Auth user ID in Employees, then sign in and set up MFA.</p><Link className="mt-4 inline-block text-blue-700 underline" href="/admin/login">Sign in</Link></>:token?<form onSubmit={submit} className="mt-5 space-y-4">
      <p className="text-sm text-slate-600">Set a unique password to complete your employee invitation.</p><label className="block text-sm">New password<input autoComplete="new-password" type="password" required minLength={12} maxLength={128} className="mt-1 w-full rounded-lg border p-3" value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <label className="block text-sm">Confirm password<input autoComplete="new-password" type="password" required minLength={12} maxLength={128} className="mt-1 w-full rounded-lg border p-3" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>
      {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={busy} className="w-full rounded-lg bg-blue-700 p-3 font-semibold text-white disabled:opacity-50">{busy?"Activating…":"Activate account"}</button>
    </form>:<p className="mt-4 text-sm text-slate-600">Open the invitation link sent by your administrator.</p>}
  </div></main>;
}
