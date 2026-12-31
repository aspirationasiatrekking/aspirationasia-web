"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Eye, Upload, Trash2, Save } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminContext";
import PackageEditorTabs from "@/components/admin/PackageEditorTabs";
import { ContinueToNextSection, useGoToNextSection } from "@/components/admin/PackageNextSection";
import { MAX_IMAGE_UPLOAD_BYTES, MAX_IMAGE_UPLOAD_MIB } from "@/lib/image-upload";
import PackageMap from "@/components/packages/PackageMap";
import type { AdminPackageList } from "@/types/admin-package";
import type { PackageMapAdmin } from "@/types/package-map";

type Package = AdminPackageList["items"][number];
const button = "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40";
const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-40";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  if (response.status === 401) {
    window.location.replace("/admin/login");
    throw new Error("Your session has expired.");
  }
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof body?.detail === "string" ? body.detail : "Unable to complete request.");
  return body as T;
}

export default function PackageMapClient({ packageId }: { packageId: string }) {
  const staff = useAdmin();
  const goToNextSection = useGoToNextSection(packageId, "map");
  const canRead = staff.permissions.includes("packages.read");
  const [pkg, setPkg] = useState<Package | null>(null);
  const [map, setMap] = useState<PackageMapAdmin | null>(null);
  const [alt, setAlt] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const base = `/api/admin/packages/${encodeURIComponent(packageId)}`;
  const mapBase = base + "/map";
  const pageBase = `/admin/packages/${encodeURIComponent(packageId)}`;
  const canEdit = pkg?.status === "draft" && staff.permissions.includes("packages.update");
  const dirty = map !== null && alt !== map.alt_text;

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    Promise.all([request<Package>(base, { signal: controller.signal }), request<PackageMapAdmin | null>(mapBase, { signal: controller.signal })])
      .then(([p, m]) => {
        if (controller.signal.aborted) return;
        setPkg(p); setMap(m); setAlt(m?.alt_text ?? "");
      }).catch(err => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load map.");
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [base, mapBase, canRead]);

  useEffect(() => {
    if (!dirty && !busy) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);

  async function run(action: () => Promise<void>) {
    if (!canEdit || pending.current) return;
    pending.current = true; setBusy(true); setError(""); setNotice("");
    try { await action(); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to save changes."); }
    finally { pending.current = false; setBusy(false); }
  }

  function applyMap(value: PackageMapAdmin | null) { setMap(value); setAlt(value?.alt_text ?? ""); }

  async function upload(file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Choose a JPEG, PNG or WebP image."); return; }
    if (!file.size || file.size > MAX_IMAGE_UPLOAD_BYTES) { setError(`Choose an image no larger than ${MAX_IMAGE_UPLOAD_MIB} MiB.`); return; }
    if (map && !window.confirm("Replace the current trip map? Unsaved alternative text will be discarded.")) return;
    await run(async () => {
      const result = await request<PackageMapAdmin>(mapBase + (map ? `?expected_id=${map.id}` : ""), { method: "POST", body: file, headers: { "Content-Type": file.type } });
      applyMap(result); setNotice("Trip map saved.");
    });
  }

  if (!canRead) return <p role="alert" className="p-8 text-red-700">Package read permission required.</p>;
  if (loading) return <p className="p-8 text-sm text-slate-500">Loading trip map...</p>;
  if (!pkg) return <p role="alert" className="p-8 text-red-700">{error || "Package not found."}</p>;

  return (
    <main className="package-editor mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-7 lg:px-9 lg:py-8" onClickCapture={event => {
      if ((dirty || busy) && (event.target as HTMLElement).closest("a") && !window.confirm("Leave the map editor? Unsaved changes may be lost.")) event.preventDefault();
    }}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/packages" className="mb-3 inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft size={16} /> Packages</Link>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">{pkg.title}</h1>
          <p className="mt-1 text-sm capitalize text-slate-500">{pkg.status}</p>
        </div>
        <Link href={pageBase + "/preview"} className={button}><Eye size={17} /> Preview</Link>
      </div>
      <PackageEditorTabs packageId={packageId} active="map" canEdit={canEdit} />
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Route map</h2>
            <p className="mt-1 text-sm text-slate-500">{canEdit ? `Upload a JPEG, PNG or WebP map (up to ${MAX_IMAGE_UPLOAD_MIB} MiB).` : "This map is read-only."}</p>
          </div>
          {canEdit && <>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={event => {
              const file = event.target.files?.[0]; event.target.value = ""; if (file) void upload(file);
            }} />
            <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className={primary}><Upload size={17} /> {busy ? "Please wait..." : map ? "Replace map" : "Upload map"}</button>
          </>}
        </div>
        {error && <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="mt-4 rounded-md bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
        {map ? <>
          <PackageMap image={map} imageBase={mapBase} />
          <p className="mb-4 text-xs text-slate-500">{map.width} × {map.height} px · {(map.size_bytes / 1024).toFixed(0)} KB · WebP</p>
          <label className="block text-sm font-medium text-slate-800" htmlFor="map-alt">Alternative text</label>
          <input id="map-alt" maxLength={300} value={alt} disabled={!canEdit || busy} onChange={event => setAlt(event.target.value)} placeholder="Describe the route shown on the map" className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          {canEdit && <div className="mt-4 flex flex-wrap justify-between gap-3">
            <button type="button" className={primary} disabled={!dirty || busy} onClick={() => void run(async () => {
              applyMap(await request<PackageMapAdmin>(mapBase + "/" + map.id, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ alt_text: alt }) }));
              setNotice("Alternative text saved.");
              goToNextSection();
            })}><Save size={16} /> Save text & continue</button>
            <button type="button" className={button + " text-red-700"} disabled={busy} onClick={() => {
              if (window.confirm("Remove this trip map?")) void run(async () => {
                await request(mapBase + "/" + map.id, { method: "DELETE" }); applyMap(null); setNotice("Trip map removed.");
              });
            }}><Trash2 size={16} /> Remove map</button>
          </div>}
        </> : <div className="mt-6 rounded-lg border border-dashed border-slate-300 p-14 text-center text-sm text-slate-500">No trip map uploaded.</div>}
      </section>
      {canEdit && <ContinueToNextSection packageId={packageId} active="map" />}
    </main>
  );
}
