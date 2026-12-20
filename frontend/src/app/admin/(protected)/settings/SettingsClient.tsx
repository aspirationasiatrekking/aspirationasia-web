"use client";

import Link from "next/link";
import { ExternalLink, ShieldCheck, UserRound, Globe } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminContext";
import { AdminPage, panel, secondary } from "@/components/admin/admin-ui";
import { siteConfig } from "@/config/site";

export default function SettingsPage() {
  const staff = useAdmin();
  return <AdminPage title="Settings" description="Your account and workspace information.">
    <div className="grid gap-5 xl:grid-cols-2">
      <section className={`${panel} p-6`}>
        <div className="flex items-center gap-3"><span className="flex size-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><UserRound size={22}/></span><div><h2 className="font-semibold">My account</h2><p className="text-xs text-slate-500">Current authenticated staff account</p></div></div>
        <dl className="mt-5 divide-y divide-slate-100">
          <div className="flex flex-wrap justify-between gap-3 py-3 text-sm"><dt className="text-slate-500">Name</dt><dd className="font-medium text-slate-900">{staff.display_name}</dd></div>
          <div className="flex flex-wrap justify-between gap-3 py-3 text-sm"><dt className="text-slate-500">Email</dt><dd className="break-all font-medium text-slate-900">{staff.email}</dd></div>
          <div className="flex flex-wrap justify-between gap-3 py-3 text-sm"><dt className="text-slate-500">Staff access</dt><dd className="inline-flex items-center gap-1.5 font-medium text-emerald-700"><ShieldCheck size={16}/> Verified</dd></div>
        </dl>
        <h3 className="mt-5 text-sm font-semibold text-slate-800">Granted permissions</h3>
        <div className="mt-3 flex flex-wrap gap-2">{staff.permissions.map(permission => <span key={permission} className="rounded-md bg-slate-100 px-2.5 py-1.5 text-xs text-slate-700">{permission}</span>)}</div>
      </section>
      <section className={`${panel} p-6`}>
        <div className="flex items-center gap-3"><span className="flex size-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Globe size={22}/></span><div><h2 className="font-semibold">Workspace</h2><p className="text-xs text-slate-500">Current website configuration</p></div></div>
        <dl className="mt-5 divide-y divide-slate-100">
          <div className="flex flex-wrap justify-between gap-3 py-3 text-sm"><dt className="text-slate-500">Business</dt><dd className="font-medium">{siteConfig.name}</dd></div>
          <div className="flex flex-wrap justify-between gap-3 py-3 text-sm"><dt className="text-slate-500">Time zone</dt><dd className="font-medium">Asia/Kathmandu</dd></div>
          <div className="flex flex-wrap justify-between gap-3 py-3 text-sm"><dt className="text-slate-500">Reservations</dt><dd className="break-all font-medium">{siteConfig.contact.email.reservations}</dd></div>
          <div className="flex flex-wrap justify-between gap-3 py-3 text-sm"><dt className="text-slate-500">WhatsApp</dt><dd className="font-medium">{siteConfig.contact.whatsapp.display}</dd></div>
        </dl>
        <p className="mt-4 text-xs leading-5 text-slate-500">Workspace configuration is read-only until settings management is connected.</p>
        <Link className={`${secondary} mt-4`} href="/" target="_blank" rel="noopener noreferrer">Open website <ExternalLink size={15}/></Link>
      </section>
    </div>
  </AdminPage>;
}
