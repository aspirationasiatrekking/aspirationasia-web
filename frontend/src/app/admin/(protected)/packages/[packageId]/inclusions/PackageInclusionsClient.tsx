"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ClipboardEvent } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, CheckCircle2, Eye, Plus, Trash2, XCircle } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminContext";
import PackageEditorTabs from "@/components/admin/PackageEditorTabs";
import { useGoToNextSection } from "@/components/admin/PackageNextSection";
import type { AdminPackageList } from "@/types/admin-package";
import type { InclusionGroup, PackageInclusions, PackageInclusionsAdmin } from "@/types/package-inclusions";

type Package = AdminPackageList["items"][number];
type Section = "inclusions" | "exclusions";
type EditorItem = { id: string; value: string };
type EditorGroup = { id: string; title: string; items: EditorItem[] };
type EditorState = Record<Section, EditorGroup[]>;

const SECTIONS: Section[] = ["inclusions", "exclusions"];
const MAX_GROUPS = 100;
const MAX_ITEMS = 100;
const MAX_TOTAL_ITEMS = 1000;
const MAX_TEXT = 100000;
const input = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50";
const button = "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-40";
const iconButton = "rounded p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed";

function editorState(value: PackageInclusions): EditorState {
  const build = (groups: InclusionGroup[]) => groups.map(group => ({
    id: crypto.randomUUID(), title: group.title,
    items: group.items.map(item => ({ id: crypto.randomUUID(), value: item })),
  }));
  return { inclusions: build(value.inclusions), exclusions: build(value.exclusions) };
}

function payload(state: EditorState): PackageInclusions {
  const build = (groups: EditorGroup[]) => groups.map(group => ({
    title: group.title, items: group.items.map(item => item.value.trim()).filter(Boolean),
  }));
  return { inclusions: build(state.inclusions), exclusions: build(state.exclusions) };
}

function move<T>(items: T[], index: number, direction: number): T[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const result = [...items];
  [result[index], result[target]] = [result[target], result[index]];
  return result;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  if (response.status === 401) {
    window.location.replace("/admin/login");
    throw new Error("Your session has expired.");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof body?.detail === "string" ? body.detail : "Unable to complete the request.");
  return body as T;
}

export default function PackageInclusionsClient({ packageId }: { packageId: string }) {
  const staff = useAdmin();
  const goToNextSection = useGoToNextSection(packageId, "inclusions");
  const canRead = staff.permissions.includes("packages.read");
  const [pkg, setPkg] = useState<Package | null>(null);
  const [saved, setSaved] = useState<PackageInclusionsAdmin | null>(null);
  const [state, setState] = useState<EditorState>({ inclusions: [], exclusions: [] });
  const [active, setActive] = useState<Section>("inclusions");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const base = `/api/admin/packages/${encodeURIComponent(packageId)}`;
  const pageBase = `/admin/packages/${encodeURIComponent(packageId)}`;
  const canEdit = pkg?.status === "draft" && staff.permissions.includes("packages.update");
  const draft = payload(state);
  const dirty = saved !== null && JSON.stringify(draft) !== JSON.stringify({ inclusions: saved.inclusions, exclusions: saved.exclusions });
  const allGroups = [...state.inclusions, ...state.exclusions];
  const itemCount = allGroups.reduce((total, group) => total + group.items.length, 0);
  const textCount = allGroups.reduce((total, group) => total + group.title.length + group.items.reduce((sum, item) => sum + item.value.length, 0), 0);
  const valid = allGroups.every(group => group.title.trim() && group.items.some(item => item.value.trim()) && group.items.every(item => item.value.length <= 500)) && itemCount <= MAX_TOTAL_ITEMS && textCount <= MAX_TEXT;

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    Promise.all([
      request<Package>(base, { signal: controller.signal }),
      request<PackageInclusionsAdmin>(base + "/inclusions", { signal: controller.signal }),
    ]).then(([packageData, inclusions]) => {
      if (controller.signal.aborted) return;
      setPkg(packageData);
      setSaved(inclusions);
      setState(editorState(inclusions));
    }).catch(err => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load sections.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [base, canRead]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function permitLeave() {
    return !saving && (!dirty || window.confirm("Discard unsaved inclusions and exclusions?"));
  }

  function editGroups(section: Section, update: (groups: EditorGroup[]) => EditorGroup[]) {
    if (!canEdit || pending.current) return;
    setState(current => ({ ...current, [section]: update(current[section]) }));
    setNotice("");
  }

  function editGroup(groupId: string, update: (group: EditorGroup) => EditorGroup) {
    editGroups(active, groups => groups.map(group => group.id === groupId ? update(group) : group));
  }

  function focusItem(id: string) {
    requestAnimationFrame(() => document.getElementById(`inclusion-item-${id}`)?.focus());
  }

  function addItem(group: EditorGroup, afterIndex = group.items.length - 1) {
    if (!canEdit || saving || group.items.length >= MAX_ITEMS || itemCount >= MAX_TOTAL_ITEMS) return;
    const id = crypto.randomUUID();
    editGroup(group.id, g => ({ ...g, items: [...g.items.slice(0, afterIndex + 1), { id, value: "" }, ...g.items.slice(afterIndex + 1)] }));
    focusItem(id);
  }

  function pasteItems(event: ClipboardEvent<HTMLTextAreaElement>, group: EditorGroup, index: number) {
    const pasted = event.clipboardData.getData("text");
    if (!/\r|\n/.test(pasted)) return;
    event.preventDefault();
    const field = event.currentTarget;
    const value = field.value.slice(0, field.selectionStart) + pasted + field.value.slice(field.selectionEnd);
    const lines = value.split(/\r\n|\r|\n/).map(line => line.trim()).filter(Boolean);
    const newTextCount = textCount - field.value.length + lines.reduce((sum, line) => sum + line.length, 0);
    if (!lines.length) return;
    if (lines.some(line => line.length > 500) || group.items.length - 1 + lines.length > MAX_ITEMS || itemCount - 1 + lines.length > MAX_TOTAL_ITEMS || newTextCount > MAX_TEXT) {
      setError("Pasted items exceed the content limits. Shorten the list and try again.");
      return;
    }
    const rows = lines.map((line, i) => ({ id: i === 0 ? group.items[index].id : crypto.randomUUID(), value: line }));
    editGroup(group.id, g => ({ ...g, items: [...g.items.slice(0, index), ...rows, ...g.items.slice(index + 1)] }));
    setError("");
    focusItem(rows[rows.length - 1].id);
  }

  async function save() {
    if (!canEdit || !saved || !dirty || !valid || pending.current) return;
    pending.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await request<PackageInclusionsAdmin>(base + "/inclusions", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, version: saved.version }),
      });
      setSaved(result);
      setState(editorState(result));
      setNotice("Inclusions and exclusions saved.");
      goToNextSection();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save. Refresh and verify before retrying.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  if (!canRead) return <p role="alert" className="p-8 text-red-700">Package read permission required.</p>;
  if (loading) return <p className="p-8 text-slate-500">Loading inclusions and exclusions…</p>;
  if (!pkg || !saved) return <div className="p-8"><p role="alert" className="text-red-700">{error || "Package not found."}</p><Link href="/admin/packages" className="mt-4 inline-block text-sky-800">Return to packages</Link></div>;

  const groups = state[active];

  return (
    <main className="package-editor mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-7 lg:px-9 lg:py-8">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/packages" onClick={e => { if (!permitLeave()) e.preventDefault(); }} className="inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft size={16}/> Packages</Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">{pkg.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{pkg.status} · Manage included and excluded services</p>
        </div>
        <Link href={pageBase + "/preview"} onClick={e => { if (!permitLeave()) e.preventDefault(); }} className={button}><Eye size={16}/> Preview saved package</Link>
      </header>
      <div onClickCapture={e => { if ((e.target as HTMLElement).closest("a") && !permitLeave()) { e.preventDefault(); e.stopPropagation(); } }}>
        <PackageEditorTabs packageId={packageId} active="inclusions" canEdit={canEdit}/>
      </div>
      {!canEdit && <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm text-slate-600">This package is read-only.</p>}
      {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error} <button type="button" className="underline" disabled={saving} onClick={() => { if (permitLeave()) window.location.reload(); }}>Refresh</button></p>}
      {notice && <p role="status" className="mb-4 text-sm text-emerald-700">{notice}</p>}
      <div className="mb-5 grid grid-cols-2 gap-3">
        {SECTIONS.map(section => {
          const Icon = section === "inclusions" ? CheckCircle2 : XCircle;
          return <button key={section} type="button" aria-pressed={section === active} disabled={saving} onClick={() => setActive(section)} className={"flex items-center gap-3 rounded-xl border p-4 text-left " + (section === active ? "border-sky-500 bg-sky-50" : "border-slate-200 bg-white hover:border-slate-400")}>
            <Icon size={23} className={section === "inclusions" ? "shrink-0 text-emerald-700" : "shrink-0 text-rose-600"}/>
            <span><span className="block font-semibold capitalize text-slate-900">{section}</span><span className="text-xs text-slate-500">{state[section].length} groups · {state[section].reduce((n,g) => n + g.items.length, 0)} items</span></span>
          </button>;
        })}
      </div>
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold capitalize text-slate-900">{active}</h2>
          {canEdit && <p className="text-xs text-slate-500">Enter adds an item · Paste one item per line · Shift+Enter adds a line break</p>}
        </div>
        {!groups.length && <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center"><h3 className="font-semibold text-slate-800">No {active} added</h3>{canEdit && <p className="mt-2 text-sm text-slate-500">Add a group to organize related services and expenses.</p>}</div>}
        {groups.map((group, groupIndex) => (
          <article key={group.id} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-end gap-2">
              <label className="min-w-40 flex-1 text-sm font-medium text-slate-700">Group title
                <input id={`inclusion-group-${group.id}`} className={input} maxLength={120} value={group.title} placeholder="e.g. Accommodation & meals" disabled={!canEdit || saving} onChange={e => editGroup(group.id, g => ({ ...g, title: e.target.value }))}/>
              </label>
              {canEdit && <div className="flex items-center gap-1">
                <button type="button" aria-label="Move group up" className={button} disabled={saving || groupIndex === 0} onClick={() => editGroups(active, values => move(values, groupIndex, -1))}><ArrowUp size={16}/></button>
                <button type="button" aria-label="Move group down" className={button} disabled={saving || groupIndex === groups.length - 1} onClick={() => editGroups(active, values => move(values, groupIndex, 1))}><ArrowDown size={16}/></button>
                <button type="button" aria-label="Delete group" className={button + " text-red-700"} disabled={saving} onClick={() => { if (window.confirm("Remove this group and its items?")) editGroups(active, values => values.filter(g => g.id !== group.id)); }}><Trash2 size={16}/></button>
              </div>}
            </div>
            <div className="space-y-2">
              {group.items.map((item, itemIndex) => (
                <div key={item.id} className="flex items-start gap-2">
                  <span aria-hidden="true" className={"mt-3 shrink-0 " + (active === "inclusions" ? "text-emerald-700" : "text-rose-600")}>{active === "inclusions" ? <CheckCircle2 size={16}/> : <XCircle size={16}/>}</span>
                  <textarea id={`inclusion-item-${item.id}`} aria-label={`Item ${itemIndex + 1} in ${group.title || "group"}`} rows={1} maxLength={500} className={input + " min-h-12 flex-1 resize-y"} value={item.value} placeholder="Describe what is included or excluded" disabled={!canEdit || saving} onKeyDown={event => {
                    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      if (item.value.trim()) addItem(group, itemIndex);
                    }
                  }} onPaste={event => pasteItems(event, group, itemIndex)} onChange={e => editGroup(group.id, g => ({ ...g, items: g.items.map(i => i.id === item.id ? { ...i, value: e.target.value } : i) }))}/>
                  {canEdit && <div className="flex gap-0">
                    <button type="button" aria-label="Move item up" className={iconButton} disabled={saving || itemIndex === 0} onClick={() => editGroup(group.id, g => ({ ...g, items: move(g.items, itemIndex, -1) }))}><ArrowUp size={15}/></button>
                    <button type="button" aria-label="Move item down" className={iconButton} disabled={saving || itemIndex === group.items.length - 1} onClick={() => editGroup(group.id, g => ({ ...g, items: move(g.items, itemIndex, 1) }))}><ArrowDown size={15}/></button>
                    <button type="button" aria-label="Delete item" className={iconButton + " text-red-700"} disabled={saving} onClick={() => editGroup(group.id, g => ({ ...g, items: g.items.filter(i => i.id !== item.id) }))}><Trash2 size={15}/></button>
                  </div>}
                </div>
              ))}
              {!group.items.length && <p className="text-sm text-amber-700">Add at least one item or remove this group before saving.</p>}
            </div>
            {canEdit && <button type="button" className={button + " mt-3"} disabled={saving || group.items.length >= MAX_ITEMS || itemCount >= MAX_TOTAL_ITEMS} onClick={() => addItem(group)}><Plus size={14}/> Add item</button>}
          </article>
        ))}
        {canEdit && <button type="button" className={button} disabled={saving || groups.length >= MAX_GROUPS || itemCount >= MAX_TOTAL_ITEMS} onClick={() => {
          const id = crypto.randomUUID();
          editGroups(active, existing => [...existing, { id, title: "", items: [{ id: crypto.randomUUID(), value: "" }] }]);
          requestAnimationFrame(() => document.getElementById(`inclusion-group-${id}`)?.focus());
        }}><Plus size={16}/> Add group</button>}
      </section>
      {canEdit && <div className="sticky bottom-0 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <p className="text-sm font-medium text-slate-700">{dirty ? "Unsaved changes" : saved.updated_at ? "All changes saved" : "No content saved yet"}</p>
          {!valid && <p role="status" className="text-xs text-amber-700">Each group needs a title and at least one item. Blank items are omitted.</p>}
        </div>
        <div className="flex gap-2">
          <button type="button" className={button} disabled={saving || !dirty} onClick={() => { setState(editorState(saved)); setError(""); setNotice(""); }}>Discard changes</button>
          <button type="button" className={primary} disabled={saving || !dirty || !valid} onClick={() => void save()}>{saving ? "Saving…" : "Save both & continue"}</button>
        </div>
      </div>}
    </main>
  );
}
