"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Eye, Plus, Save, Trash2 } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminContext";
import PackageEditorTabs from "@/components/admin/PackageEditorTabs";
import { useGoToNextSection } from "@/components/admin/PackageNextSection";
import { useKathmanduDate } from "@/components/packages/DepartureCalendar";
import { editorRequest } from "@/lib/api/package-editor-client";
import type { AdminPackage } from "@/types/admin-package";
import { CURRENCIES, type Currency, type Departure, type FAQ, type PackageDetailsAdmin, type DepartureStatus } from "@/types/package-details";

type Tier = { min: string; max: string; price: string; sale: string };
type FormState = { currency: Currency; prices: Tier[]; departures: Departure[]; booking_notes: string; faqs: FAQ[] };
const initial: FormState = { currency: "USD", prices: [], departures: [], booking_notes: "", faqs: [] };
const input = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50";
const button = "inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40";
const primary = "inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-40";
const section = "rounded-2xl border border-slate-200 bg-white p-5 sm:p-6";
const label = "mb-1 block text-xs font-medium text-slate-600";

function formState(value: PackageDetailsAdmin): FormState {
  return {
    currency: value.currency,
    prices: value.prices.map(t => ({ min: String(t.min_people), max: String(t.max_people), price: (t.price_minor / 100).toFixed(2), sale: t.sale_minor === null ? "" : (t.sale_minor / 100).toFixed(2) })),
    departures: value.departures, booking_notes: value.booking_notes, faqs: value.faqs,
  };
}

function minor(value: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value)) throw new Error("Enter prices with at most two decimal places.");
  const [whole, fraction = ""] = value.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (amount < 1 || amount > 100_000_000) throw new Error("Price must be greater than zero and at most 1,000,000.");
  return amount;
}

function replace<T>(items: T[], index: number, value: T): T[] {
  return items.map((item, i) => i === index ? value : item);
}

export default function PackageDetailsClient({ packageId }: { packageId: string }) {
  const staff = useAdmin();
  const goToNextSection = useGoToNextSection(packageId, "details");
  const today = useKathmanduDate();
  const canRead = staff.permissions.includes("packages.read");
  const [pkg, setPkg] = useState<AdminPackage | null>(null);
  const [saved, setSaved] = useState<PackageDetailsAdmin | null>(null);
  const [form, setForm] = useState<FormState>(initial);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const base = `/api/admin/packages/${encodeURIComponent(packageId)}`;
  const pageBase = `/admin/packages/${encodeURIComponent(packageId)}`;
  const canEdit = pkg?.status === "draft" && staff.permissions.includes("packages.update");
  const dirty = saved !== null && JSON.stringify(form) !== JSON.stringify(formState(saved));

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    Promise.all([
      editorRequest<AdminPackage>(base, { signal: controller.signal }),
      editorRequest<PackageDetailsAdmin>(base + "/details", { signal: controller.signal }),
    ]).then(([p, d]) => {
      if (controller.signal.aborted) return;
      setPkg(p); setSaved(d); setForm(formState(d));
    }).catch(err => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load details.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [base, canRead]);

  useEffect(() => {
    if (!dirty && !busy) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!canEdit || !saved || pending.current) return;
    pending.current = true; setBusy(true); setError(""); setNotice("");
    try {
      const prices = form.prices.map(t => {
        if (!/^\d+$/.test(t.min) || !/^\d+$/.test(t.max)) throw new Error("Enter valid group sizes.");
        const min_people = Number(t.min), max_people = Number(t.max);
        if (min_people < 1 || max_people < min_people || max_people > 1000) throw new Error("Group size must be between 1 and 1000.");
        const price_minor = minor(t.price), sale_minor = t.sale ? minor(t.sale) : null;
        if (sale_minor !== null && sale_minor >= price_minor) throw new Error("Sale price must be lower than regular price.");
        return { min_people, max_people, price_minor, sale_minor };
      }).sort((a,b) => a.min_people - b.min_people);
      if (prices.some((tier, i) => i > 0 && prices[i-1].max_people >= tier.min_people)) throw new Error("Group size ranges must not overlap.");
      if (form.departures.some(d => !d.start_date) || new Set(form.departures.map(d => d.start_date)).size !== form.departures.length) throw new Error("Enter a unique date for each departure.");
      const existingDates = new Set(saved.departures.map(d => d.start_date));
      if (!today || form.departures.some(d => d.start_date < today && !existingDates.has(d.start_date))) throw new Error("New departures cannot start before today (Nepal time).");
      const result = await editorRequest<PackageDetailsAdmin>(base + "/details", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, prices, version: saved.version }),
      });
      setSaved(result); setForm(formState(result)); setNotice("Package details saved.");
      goToNextSection();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save details."); }
    finally { setBusy(false); pending.current = false; }
  }

  if (!canRead) return <p role="alert" className="p-8 text-red-700">Package read permission required.</p>;
  if (loading) return <p className="p-8 text-sm text-slate-500">Loading details...</p>;
  if (!pkg || !saved) return <p role="alert" className="p-8 text-red-700">{error || "Package not found."}</p>;
  const disabled = !canEdit || busy;
  const setTier = (index: number, update: Partial<Tier>) => setForm(s => ({ ...s, prices: replace(s.prices, index, { ...s.prices[index], ...update }) }));
  const setDeparture = (index: number, update: Partial<Departure>) => setForm(s => ({ ...s, departures: replace(s.departures, index, { ...s.departures[index], ...update }) }));
  const setFAQ = (index: number, update: Partial<FAQ>) => setForm(s => ({ ...s, faqs: replace(s.faqs, index, { ...s.faqs[index], ...update }) }));
  const remove = (key: "prices" | "departures" | "faqs", index: number) => setForm(s => ({ ...s, [key]: s[key].filter((_,i) => i !== index) }));

  return (
    <main className="package-editor mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-7 lg:px-9 lg:py-8" onClickCapture={event => {
      if ((dirty || busy) && (event.target as HTMLElement).closest("a") && !window.confirm("Leave the editor? Unsaved changes may be lost.")) event.preventDefault();
    }}>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div><Link href="/admin/packages" className="mb-3 inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft size={16}/> Packages</Link><h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">{pkg.title}</h1><p className="mt-1 text-sm capitalize text-slate-500">{pkg.status}</p></div>
        <Link href={pageBase + "/preview"} className={button}><Eye size={17}/> Preview</Link>
      </header>
      <PackageEditorTabs packageId={packageId} active="details" canEdit={canEdit} />
      {!canEdit && <p className="mb-4 text-sm text-slate-600">This package is read-only.</p>}
      <form onSubmit={save} className="space-y-6">
        <fieldset disabled={disabled} className="space-y-6">
          <section className={section}>
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold text-slate-900">Group pricing</h2><p className="text-sm text-slate-500">Per-person prices by group size. Sale price is optional.</p></div><button type="button" className={button} disabled={form.prices.length >= 50} onClick={() => setForm(s => ({ ...s, prices: [...s.prices, { min: "", max: "", price: "", sale: "" }] }))}><Plus size={16}/> Add tier</button></div>
            <label className="mb-4 block max-w-48"><span className={label}>Currency</span><select className={input} value={form.currency} onChange={e => setForm(s => ({ ...s, currency: e.target.value as Currency }))}>{CURRENCIES.map(c => <option key={c}>{c}</option>)}</select></label>
            {form.prices.length === 0 && <p className="text-sm text-slate-500">No pricing tiers. The public price table will be hidden.</p>}
            {form.prices.map((tier,i) => <div key={i} className="mb-3 grid grid-cols-2 items-end gap-3 rounded-lg border border-slate-200 p-3 lg:grid-cols-[1fr_1fr_1fr_1fr_auto]">
              {(["min","max","price","sale"] as const).map(key => <label key={key}><span className={label}>{{min:"Minimum people",max:"Maximum people",price:"Regular price",sale:"Sale price"}[key]}</span><input className={input} inputMode={key === "min" || key === "max" ? "numeric" : "decimal"} required={key !== "sale"} value={tier[key]} onChange={e => setTier(i,{[key]:e.target.value})}/></label>)}
              <button type="button" aria-label={`Remove tier ${i+1}`} className={button} onClick={() => remove("prices",i)}><Trash2 size={16}/></button>
            </div>)}
          </section>
          <section className={section}>
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold text-slate-900">Fixed departures</h2><p className="text-sm text-slate-500">Set dates and availability manually. New departures must be today or later (Nepal time).</p></div><button type="button" className={button} disabled={!today || form.departures.length >= 100} onClick={() => setForm(s => ({ ...s, departures: [...s.departures, { start_date: "", status: "available", note: "" }] }))}><Plus size={16}/> Add departure</button></div>
            {form.departures.length === 0 && <p className="text-sm text-slate-500">No fixed departures scheduled.</p>}
            {form.departures.map((d,i) => <div key={i} className="mb-3 grid items-end gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-[1fr_1fr_2fr_auto]">
              <div><label><span className={label}>Start date</span><input type="date" required min={today && d.start_date && d.start_date < today && saved.departures.some(old => old.start_date === d.start_date) ? d.start_date : today || undefined} readOnly={!!today && !!d.start_date && d.start_date < today && saved.departures.some(old => old.start_date === d.start_date)} disabled={!today} className={input} value={d.start_date} onChange={e => { if (!e.target.value || e.target.value >= today) setDeparture(i,{start_date:e.target.value}); }}/></label>{today && d.start_date && d.start_date < today && <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500"><span>Past departure</span>{canEdit && <button type="button" className="font-medium text-blue-700 underline" onClick={() => setDeparture(i,{start_date:""})}>Reschedule</button>}</div>}</div>
              <label><span className={label}>Availability</span><select className={input} value={d.status} onChange={e => setDeparture(i,{status:e.target.value as DepartureStatus})}><option value="available">Available</option><option value="guaranteed">Guaranteed</option><option value="sold_out">Sold out</option><option value="cancelled">Cancelled</option></select></label>
              <label><span className={label}>Note (optional)</span><input className={input} maxLength={200} value={d.note} onChange={e => setDeparture(i,{note:e.target.value})}/></label>
              <button type="button" aria-label={`Remove departure ${i+1}`} className={button} onClick={() => remove("departures",i)}><Trash2 size={16}/></button>
            </div>)}
          </section>
          <section className={section}>
            <h2 className="mb-4 text-lg font-semibold text-slate-900">Booking information</h2>
            <label><span className={label}>Public booking notes (optional)</span><textarea rows={5} maxLength={4000} className={input} value={form.booking_notes} onChange={e => setForm(s => ({ ...s, booking_notes:e.target.value }))} placeholder="Payment terms, booking requirements or things travellers should know."/></label>
          </section>
          <section className={section}>
            <div className="mb-5 flex flex-wrap justify-between gap-3"><h2 className="text-lg font-semibold text-slate-900">FAQs</h2><button type="button" className={button} disabled={form.faqs.length >= 50} onClick={() => setForm(s => ({ ...s, faqs:[...s.faqs,{question:"",answer:""}] }))}><Plus size={16}/> Add question</button></div>
            {form.faqs.length === 0 && <p className="text-sm text-slate-500">No frequently asked questions.</p>}
            {form.faqs.map((faq,i) => <div key={i} className="mb-3 space-y-3 rounded-lg border border-slate-200 p-3">
              <label className="block"><span className={label}>Question</span><input required maxLength={200} className={input} value={faq.question} onChange={e => setFAQ(i,{question:e.target.value})}/></label>
              <label className="block"><span className={label}>Answer</span><textarea required rows={3} maxLength={3000} className={input} value={faq.answer} onChange={e => setFAQ(i,{answer:e.target.value})}/></label>
              <button type="button" className={button} onClick={() => remove("faqs",i)}><Trash2 size={16}/> Remove question</button>
            </div>)}
          </section>
        </fieldset>
        {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
        {canEdit && <div className="sticky bottom-0 flex items-center justify-between gap-3 rounded-t-xl border border-slate-200 bg-white p-4"><span className="text-sm text-slate-500">{dirty ? "Unsaved changes" : "All changes saved"}</span><button type="submit" disabled={!dirty || busy} className={primary}><Save size={16}/> {busy ? "Saving..." : "Save & continue"}</button></div>}
      </form>
    </main>
  );
}
