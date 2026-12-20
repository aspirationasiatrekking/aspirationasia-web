"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Archive, Eye, Globe, Pencil } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminContext";
import PackageEditorTabs from "@/components/admin/PackageEditorTabs";
import { editorRequest } from "@/lib/api/package-editor-client";
import type { AdminPackage, PackageStatus } from "@/types/admin-package";

const button = "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40";
const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-40";

export default function PackageStatusClient({ packageId }: { packageId: string }) {
  const staff = useAdmin();
  const canRead = staff.permissions.includes("packages.read");
  const canPublish = staff.permissions.includes("packages.publish");
  const canArchive = staff.permissions.includes("packages.archive");
  const [pkg,setPkg] = useState<AdminPackage | null>(null);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const pending = useRef(false);
  const base = `/api/admin/packages/${encodeURIComponent(packageId)}`;
  const pageBase = `/admin/packages/${encodeURIComponent(packageId)}`;

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    editorRequest<AdminPackage>(base, { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) setPkg(value);
    }).catch(err => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load package.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  },[base, canRead]);

  async function change(target: PackageStatus, prompt: string) {
    if (!pkg || pending.current || !window.confirm(prompt)) return;
    pending.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const result = await editorRequest<AdminPackage>(base + "/status", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expected: pkg.status, target }),
      });
      setPkg(result);
      setNotice(target === "published" ? "Package published." : target === "draft" ? "Package returned to draft and is available in Packages." : "Package moved to Archives.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to change status."); }
    finally { setBusy(false); pending.current = false; }
  }

  if (!canRead) return <p role="alert" className="p-8 text-red-700">Package read permission required.</p>;
  if (loading) return <p className="p-8 text-sm text-slate-500">Loading package...</p>;
  if (!pkg) return <p role="alert" className="p-8 text-red-700">{error || "Package not found."}</p>;
  const canEdit = pkg.status === "draft" && staff.permissions.includes("packages.update");

  return (
    <main className="package-editor mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-7 lg:px-9 lg:py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div><Link href={pkg.status === "archived" ? "/admin/archives" : "/admin/packages"} className="mb-3 inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft size={16}/> {pkg.status === "archived" ? "Archives" : "Packages"}</Link><h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">{pkg.title}</h1><p className="mt-1 text-sm text-slate-500">{pkg.duration_value} days</p></div>
        <Link href={pageBase + "/preview"} className={button}><Eye size={17}/> Preview saved package</Link>
      </header>
      <PackageEditorTabs packageId={packageId} active="status" canEdit={canEdit}/>
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-6 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Publication status</h2>
          <span className={`rounded-full px-3 py-1 text-sm font-medium capitalize ${pkg.status === "published" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>{pkg.status}</span>
        </div>
        <p className="mb-5 text-sm leading-6 text-slate-600">
          {pkg.status === "draft" ? "Only staff can view drafts. Preview and check all saved sections before publishing." : pkg.status === "published" ? "This package is visible on the public website. Return it to draft before editing; this temporarily removes it from public view." : "This package is hidden from the public website. Restore it to draft to edit or publish again."}
        </p>
        {pkg.status === "published" && <Link href={`/trips/${encodeURIComponent(pkg.slug)}`} target="_blank" rel="noopener noreferrer" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-sky-800"><Globe size={16}/> Open public package</Link>}
        {error && <p role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-md bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
        <div className="flex flex-wrap gap-3">
          {pkg.status === "draft" && canPublish && <button type="button" disabled={busy} className={primary} onClick={() => void change("published","Publish the saved package on the public website?")}><Globe size={17}/> Publish package</button>}
          {pkg.status === "published" && canPublish && <button type="button" disabled={busy} className={primary} onClick={() => void change("draft","Unpublish this package and return it to draft?")}><Pencil size={17}/> Return to draft</button>}
          {pkg.status !== "archived" && canArchive && <button type="button" disabled={busy} className={button} onClick={() => void change("archived","Archive this package? It will no longer be publicly visible.")}><Archive size={17}/> Archive package</button>}
          {pkg.status === "archived" && canArchive && <button type="button" disabled={busy} className={primary} onClick={() => void change("draft","Restore this package as a draft?")}><Pencil size={17}/> Restore draft</button>}
          {busy && <span role="status" className="self-center text-sm text-slate-500">Updating status...</span>}
        </div>
        {!canPublish && !canArchive && <p className="mt-4 text-sm text-slate-500">You do not have permission to change publication status.</p>}
      </section>
    </main>
  );
}
