"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Eye, Plus, Trash2, Upload } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminContext";
import PackageEditorTabs from "@/components/admin/PackageEditorTabs";
import { ContinueToNextSection } from "@/components/admin/PackageNextSection";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { MAX_IMAGE_UPLOAD_BYTES, MAX_IMAGE_UPLOAD_MIB } from "@/lib/image-upload";
import { FACT_ICONS } from "@/components/packages/PackageOverview";
import type { AdminPackageList } from "@/types/admin-package";
import type { Itinerary, ItineraryDay, ItineraryFields, ItineraryImage } from "@/types/package-itinerary";

const inputStyle = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50";
const buttonStyle = "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
const primaryStyle = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-40";
type Package = AdminPackageList["items"][number];

function fields(day: ItineraryDay): ItineraryFields {
  return { title: day.title, description: day.description, metrics: day.metrics, accommodation: day.accommodation, meals: day.meals };
}

function moved<T>(items: T[], index: number, direction: number): T[] {
  const result = [...items];
  [result[index], result[index + direction]] = [result[index + direction], result[index]];
  return result;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  if (response.status === 401) {
    window.location.replace("/admin/login");
    throw new Error("Your session has expired.");
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(typeof error?.detail === "string" ? error.detail : "Unable to complete the request.");
  }
  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

function ImageCard({ image, src, disabled, canEdit, index, total, onMove, onSave, onDelete }: {
  image: ItineraryImage; src: string; disabled: boolean; canEdit: boolean; index: number; total: number;
  onMove: (direction: number) => void; onSave: (value: string) => void; onDelete: () => void;
}) {
  const [alt, setAlt] = useState(image.alt_text);
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200">
      <a href={src} target="_blank" rel="noopener noreferrer" className="relative block aspect-video bg-slate-100">
        <Image src={src} alt={image.alt_text || "Itinerary photograph"} fill unoptimized sizes="(min-width: 1024px) 280px, 80vw" className="object-cover" />
      </a>
      <div className="space-y-2 p-3">
        <p className="text-xs text-slate-500">{image.width} × {image.height} · {Math.ceil(image.size_bytes / 1024)} KB</p>
        <label className="block text-xs font-medium text-slate-700">Alternative text
          <input className={inputStyle} maxLength={300} value={alt} disabled={!canEdit || disabled} onChange={e => setAlt(e.target.value)} />
        </label>
        {canEdit && <div className="flex flex-wrap gap-1">
          <button type="button" className={buttonStyle} disabled={disabled || index === 0} aria-label="Move image earlier" onClick={() => onMove(-1)}><ArrowUp size={14}/></button>
          <button type="button" className={buttonStyle} disabled={disabled || index === total - 1} aria-label="Move image later" onClick={() => onMove(1)}><ArrowDown size={14}/></button>
          <button type="button" className={buttonStyle} disabled={disabled || alt === image.alt_text} onClick={() => onSave(alt)}>Save text</button>
          <button type="button" className={buttonStyle + " text-red-700"} disabled={disabled} aria-label="Delete image" onClick={onDelete}><Trash2 size={14}/></button>
        </div>}
      </div>
    </div>
  );
}

export default function PackageItineraryClient({ packageId }: { packageId: string }) {
  const staff = useAdmin();
  const canRead = staff.permissions.includes("packages.read");
  const [pkg, setPkg] = useState<Package | null>(null);
  const [data, setData] = useState<Itinerary | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ItineraryFields | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editorVersion, setEditorVersion] = useState(0);
  const lock = useRef(false);
  const root = `/api/admin/packages/${encodeURIComponent(packageId)}`;
  const base = root + "/itinerary";
  const pageBase = `/admin/packages/${encodeURIComponent(packageId)}`;
  const selected = data?.items.find(day => day.id === selectedId);
  const canEdit = pkg?.status === "draft" && staff.permissions.includes("packages.update");
  const dirty = !!(selected && draft && JSON.stringify(fields(selected)) !== JSON.stringify(draft));

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    Promise.all([
      request<Package>(root, { signal: controller.signal }),
      request<Itinerary>(base, { signal: controller.signal }),
    ]).then(([packageData, itinerary]) => {
      if (controller.signal.aborted) return;
      setPkg(packageData); setData(itinerary);
      const first = itinerary.items[0];
      setSelectedId(first?.id ?? null); setDraft(first ? fields(first) : null);
    }).catch(err => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load itinerary.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [root, base, canRead]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function permitLeave() { return !dirty || window.confirm("Discard unsaved day changes?"); }

  function selectDay(day: ItineraryDay) {
    if (day.id === selectedId || !permitLeave()) return;
    setSelectedId(day.id); setDraft(fields(day)); setError(""); setNotice("");
  }

  function replaceDay(day: ItineraryDay) {
    setData(current => current ? { ...current, items: current.items.map(item => item.id === day.id ? day : item) } : current);
  }

  function replaceImages(dayId: string, images: ItineraryImage[]) {
    setData(current => current ? { ...current, items: current.items.map(day => day.id === dayId ? { ...day, images } : day) } : current);
  }

  async function run(task: () => Promise<void>, success: string) {
    if (!canEdit || lock.current) return;
    lock.current = true; setBusy(true); setError(""); setNotice("");
    try { await task(); setNotice(success); }
    catch (err) { setError(err instanceof Error ? err.message : "Request failed. Refresh and try again."); }
    finally { lock.current = false; setBusy(false); }
  }

  function change<K extends keyof ItineraryFields>(key: K, value: ItineraryFields[K]) {
    setDraft(current => current ? { ...current, [key]: value } : current);
  }

  if (!canRead) return <p role="alert" className="p-8 text-red-700">Package read permission required.</p>;
  if (loading) return <p className="p-8 text-slate-500">Loading itinerary…</p>;
  if (!pkg || !data) return <div className="p-8"><p role="alert" className="text-red-700">{error || "Package not found."}</p><Link className="mt-4 inline-block text-sky-800" href="/admin/packages">Return to packages</Link></div>;

  const days = data.items;

  return (
    <main className="package-editor mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-7 lg:px-9 lg:py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/packages" onClick={e => { if (busy || !permitLeave()) e.preventDefault(); }} className="inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft size={16}/> Packages</Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">{pkg.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{days.length} of {data.duration_value} itinerary days · {pkg.status}</p>
        </div>
        <Link href={pageBase + "/preview"} onClick={e => { if (busy || !permitLeave()) e.preventDefault(); }} className={buttonStyle}><Eye size={16}/> Preview saved package</Link>
      </div>
      <div onClickCapture={e => { if ((e.target as HTMLElement).closest("a") && (busy || !permitLeave())) { e.preventDefault(); e.stopPropagation(); } }}>
        <PackageEditorTabs packageId={packageId} active="itinerary" canEdit={Boolean(canEdit)} />
      </div>
      {!canEdit && <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm text-slate-600">This itinerary is read-only.</p>}
      {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error} <button type="button" className="underline" onClick={() => { if (permitLeave()) window.location.reload(); }}>Refresh</button></p>}
      {notice && <p role="status" className="mb-4 text-sm text-emerald-700">{notice}</p>}
      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="self-start rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 font-semibold text-slate-900">Itinerary days</h2>
          <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-sky-800" style={{ width: `${Math.min(100, days.length / data.duration_value * 100)}%` }}/></div>
          {days.length === 0 && <p className="py-4 text-sm text-slate-500">No itinerary days yet.</p>}
          <ol className="space-y-2">
            {days.map((day, index) => <li key={day.id} className={"flex items-center gap-1 rounded-lg border p-2 " + (selectedId === day.id ? "border-sky-300 bg-sky-50" : "border-slate-200")}>
              <button type="button" disabled={busy} className="min-w-0 flex-1 text-left" onClick={() => selectDay(day)}>
                <span className="block text-xs font-semibold text-sky-800">Day {day.day_number}</span>
                <span className="block truncate text-sm text-slate-800">{day.title}</span>
              </button>
              {canEdit && <div className="flex flex-col">
                {([-1, 1] as const).map(direction => <button key={direction} type="button" aria-label={direction === -1 ? "Move day up" : "Move day down"} disabled={busy || index + direction < 0 || index + direction >= days.length} className="rounded p-1 text-slate-600 hover:bg-slate-200 disabled:opacity-25" onClick={() => void run(async () => {
                  setData(await request<Itinerary>(base + "/order", json("PUT", { day_ids: moved(days, index, direction).map(item => item.id) })));
                }, "Day order saved.")}>{direction === -1 ? <ArrowUp size={14}/> : <ArrowDown size={14}/>}</button>)}
              </div>}
            </li>)}
          </ol>
          {canEdit && <form className="mt-4 space-y-2" onSubmit={e => {
            e.preventDefault(); if (!permitLeave()) return;
            void run(async () => {
              const day = await request<ItineraryDay>(base, json("POST", { title: newTitle.trim() }));
              setData(current => current ? { ...current, items: [...current.items, day] } : current);
              setNewTitle(""); setSelectedId(day.id); setDraft(fields(day));
            }, "Day created.");
          }}>
            <label className="block text-xs font-medium text-slate-700">New day title<input className={inputStyle} required maxLength={200} value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="Arrival in Kathmandu" disabled={busy || days.length >= data.duration_value}/></label>
            <button type="submit" className={primaryStyle + " w-full"} disabled={busy || !newTitle.trim() || days.length >= data.duration_value}><Plus size={16}/> Add day</button>
            {days.length >= data.duration_value && <p className="text-xs text-slate-500">Package duration reached.</p>}
          </form>}
        </aside>
        <div className="min-w-0 space-y-5">
          {selected && draft ? <>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="mb-5 flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-slate-900">Day {selected.day_number}</h2>
                {dirty && <span className="text-xs text-amber-700">Unsaved changes</span>}
              </div>
              <form className="space-y-5" onSubmit={e => {
                e.preventDefault();
                void run(async () => {
                  const day = await request<ItineraryDay>(base + "/" + selected.id, json("PUT", draft));
                  replaceDay(day); setDraft(fields(day)); setEditorVersion(v => v + 1);
                }, "Day saved.");
              }}>
                <label className="block text-sm font-medium text-slate-700">Day title<input required maxLength={200} className={inputStyle} value={draft.title} disabled={!canEdit || busy} onChange={e => change("title", e.target.value)}/></label>
                <div><h3 className="mb-2 text-sm font-medium text-slate-700">Description</h3>
                  <RichTextEditor key={selected.id + ":" + editorVersion} initialContent={draft.description} onChange={value => change("description", value)} disabled={!canEdit || busy}/>
                </div>
                <div>
                  <div className="mb-3 flex justify-between gap-2"><h3 className="text-sm font-medium text-slate-700">Day metrics ({draft.metrics.length}/{data.max_metrics_per_day})</h3>
                    {canEdit && <button type="button" className={buttonStyle} disabled={busy || draft.metrics.length >= data.max_metrics_per_day} onClick={() => change("metrics", [...draft.metrics, { icon: "mountain", label: "", value: "" }])}><Plus size={14}/> Add metric</button>}
                  </div>
                  <div className="space-y-2">
                    {draft.metrics.map((metric, index) => <div key={index} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[110px_1fr_1fr_auto]">
                      <select aria-label="Metric icon" className={inputStyle} disabled={!canEdit || busy} value={metric.icon} onChange={e => change("metrics", draft.metrics.map((m, i) => i === index ? { ...m, icon: e.target.value } : m))}>{Object.keys(FACT_ICONS).map(icon => <option key={icon}>{icon}</option>)}</select>
                      <input aria-label="Metric label" required maxLength={80} className={inputStyle} disabled={!canEdit || busy} value={metric.label} placeholder="Altitude" onChange={e => change("metrics", draft.metrics.map((m, i) => i === index ? { ...m, label: e.target.value } : m))}/>
                      <input aria-label="Metric value" required maxLength={300} className={inputStyle} disabled={!canEdit || busy} value={metric.value} placeholder="3,440 m" onChange={e => change("metrics", draft.metrics.map((m, i) => i === index ? { ...m, value: e.target.value } : m))}/>
                      {canEdit && <button type="button" aria-label="Remove metric" className={buttonStyle} disabled={busy} onClick={() => change("metrics", draft.metrics.filter((_, i) => i !== index))}><Trash2 size={15}/></button>}
                    </div>)}
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-medium text-slate-700">Accommodation<input maxLength={200} className={inputStyle} disabled={!canEdit || busy} value={draft.accommodation} onChange={e => change("accommodation", e.target.value)} placeholder="Teahouse"/></label>
                  <label className="block text-sm font-medium text-slate-700">Meals<input maxLength={300} className={inputStyle} disabled={!canEdit || busy} value={draft.meals} onChange={e => change("meals", e.target.value)} placeholder="Breakfast, lunch and dinner"/></label>
                </div>
                {canEdit && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                  <button type="button" className={buttonStyle + " text-red-700"} disabled={busy} onClick={() => {
                    if (!window.confirm(`Delete Day ${selected.day_number} and all its images? This cannot be undone.`)) return;
                    void run(async () => {
                      await request(base + "/" + selected.id, { method: "DELETE" });
                      const result = await request<Itinerary>(base);
                      setData(result);
                      const next = result.items[0]; setSelectedId(next?.id ?? null); setDraft(next ? fields(next) : null);
                    }, "Day deleted.");
                  }}><Trash2 size={15}/> Delete day</button>
                  <div className="flex gap-2">
                    <button type="button" className={buttonStyle} disabled={busy || !dirty} onClick={() => { setDraft(fields(selected)); setEditorVersion(v => v + 1); }}>Discard changes</button>
                    <button type="submit" className={primaryStyle} disabled={busy || !dirty || !draft.title.trim()}> {busy ? "Working…" : "Save day"}</button>
                  </div>
                </div>}
              </form>
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="font-semibold text-slate-900">Day photographs</h2><p className="text-xs text-slate-500">{selected.images.length}/{data.max_images_per_day} · Images save immediately</p></div>
                {canEdit && <label className={buttonStyle + (busy || selected.images.length >= data.max_images_per_day ? " opacity-40" : " cursor-pointer")}>
                  <Upload size={16}/> Upload images
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={busy || selected.images.length >= data.max_images_per_day} onChange={event => {
                    const files = Array.from(event.target.files ?? []); event.target.value = "";
                    if (!files.length) return;
                    if (files.length > data.max_images_per_day - selected.images.length) { setError("Too many images selected."); return; }
                    if (files.some(f => f.size > MAX_IMAGE_UPLOAD_BYTES)) { setError(`Each image must be at most ${MAX_IMAGE_UPLOAD_MIB} MiB.`); return; }
                    void run(async () => {
                      const images = [...selected.images];
                      for (const file of files) {
                        const image = await request<ItineraryImage>(base + "/" + selected.id + "/images", { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
                        images.push(image);
                        replaceImages(selected.id, [...images]);
                      }
                    }, "Images uploaded.");
                  }}/>
                </label>}
              </div>
              {selected.images.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">No photographs added to this day.</p>}
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {selected.images.map((image,index) => {
                  const imageBase = base + "/" + selected.id + "/images";
                  return <ImageCard key={image.id + image.updated_at} image={image} src={imageBase + "/" + image.id + "/file"} index={index} total={selected.images.length} disabled={busy} canEdit={Boolean(canEdit)} onMove={direction => void run(async () => {
                    replaceImages(selected.id, await request<ItineraryImage[]>(imageBase + "/order", json("PUT", { image_ids: moved(selected.images, index, direction).map(item => item.id) })));
                  }, "Image order saved.")} onSave={alt => void run(async () => {
                    const updated = await request<ItineraryImage>(imageBase + "/" + image.id, json("PATCH", { alt_text: alt }));
                    replaceImages(selected.id, selected.images.map(item => item.id === updated.id ? updated : item));
                  }, "Alternative text saved.")} onDelete={() => {
                    if (!window.confirm("Remove this photograph?")) return;
                    void run(async () => {
                      await request(imageBase + "/" + image.id, { method: "DELETE" });
                      replaceImages(selected.id, selected.images.filter(item => item.id !== image.id).map((item, position) => ({ ...item, position })));
                    }, "Image deleted.");
                  }}/>;
                })}
              </div>
            </section>
          </> : <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center"><h2 className="font-semibold text-slate-800">Build the trip day by day</h2><p className="mt-2 text-sm text-slate-500">Add a day to start the itinerary.</p></div>}
        </div>
      </div>
      {canEdit && <ContinueToNextSection packageId={packageId} active="itinerary" canLeave={() => !busy && permitLeave()} />}
    </main>
  );
}
