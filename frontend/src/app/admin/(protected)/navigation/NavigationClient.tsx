"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Plus, Save, Trash2 } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminContext";
import { AdminPage, panel, primary, secondary, PackageStatusBadge } from "@/components/admin/admin-ui";
import type { AdminPackageList } from "@/types/admin-package";
import type { NavigationConfig, NavigationGroup } from "@/types/site-navigation";

type Package = AdminPackageList["items"][number];
const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none";
function move<T>(items: T[], from: number, to: number) {
  const copy = [...items];
  if (from < 0 || to < 0 || from >= copy.length || to >= copy.length) return copy;
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

export default function NavigationClient({ initialPackageId = "" }: { initialPackageId?: string }) {
  const staff = useAdmin();
  const canRead = staff.permissions.includes("navigation.read") && staff.permissions.includes("packages.read");
  const canWrite = canRead && staff.permissions.includes("navigation.manage");
  const [config, setConfig] = useState<NavigationConfig | null>(null);
  const [saved, setSaved] = useState("");
  const [packages, setPackages] = useState<Package[]>([]);
  const [groupId, setGroupId] = useState("nepal-trekking");
  const [scope, setScope] = useState("");
  const [query, setQuery] = useState(initialPackageId);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragIndex, setDragIndex] = useState<{ kind: "group" | "subgroup" | "package"; index: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const dirty = config !== null && JSON.stringify(config) !== saved;

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    async function load() {
      try {
        const r = await fetch("/api/admin/navigation", { cache: "no-store", signal: controller.signal });
        if (!r.ok) throw new Error("Unable to load navigation. Check staff permissions.");
        const data: NavigationConfig = await r.json();
        const result: Package[] = [];
        let offset = 0;
        while (true) {
          const response = await fetch(`/api/admin/packages?limit=100&offset=${offset}`, { cache: "no-store", signal: controller.signal });
          if (!response.ok) throw new Error("Unable to load packages.");
          const page: AdminPackageList = await response.json();
          result.push(...page.items);
          offset += page.items.length;
          if (!page.items.length || offset >= page.total) break;
        }
        if (!controller.signal.aborted) {
          setConfig(data); setSaved(JSON.stringify(data)); setPackages(result); setError("");
          if (initialPackageId) setQuery(result.find(p => p.id === initialPackageId)?.title ?? initialPackageId);
          setGroupId(data.groups[0].id); setScope(data.groups[0].subgroups[0]?.id ?? "");
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load navigation.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [canRead, reload, initialPackageId]);

  useEffect(() => {
    if (!dirty) return;
    function prevent(event: BeforeUnloadEvent) { event.preventDefault(); }
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [dirty]);

  const group = config?.groups.find(g => g.id === groupId);
  const selected = scope === "featured" ? config?.featured_ids ?? [] :
    group?.subgroups.length ? group.subgroups.find(s => s.id === scope)?.package_ids ?? [] : group?.package_ids ?? [];
  const byId = new Map(packages.map(pkg => [pkg.id, pkg]));
  const assigned = new Set(group ? [...group.package_ids, ...group.subgroups.flatMap(s => s.package_ids)] : []);
  const editing = canWrite && !busy && !loading;
  function changeGroup(fn: (g: NavigationGroup) => NavigationGroup) {
    setConfig(prev => prev ? { ...prev, groups: prev.groups.map(g => g.id === groupId ? fn(g) : g) } : prev);
  }
  function changeIds(ids: string[]) {
    if (scope === "featured") setConfig(prev => prev ? { ...prev, featured_ids: ids } : prev);
    else changeGroup(g => g.subgroups.length
      ? { ...g, subgroups: g.subgroups.map(s => s.id === scope ? { ...s, package_ids: ids } : s) }
      : { ...g, package_ids: ids });
  }
  function reorderGroup(from: number, to: number) {
    if (!editing) return;
    setConfig(prev => prev ? { ...prev, groups: move(prev.groups, from, to) } : prev);
  }
  async function save() {
    if (!config || !editing) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/navigation", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(config),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Unable to save navigation.");
      setConfig(data); setSaved(JSON.stringify(data)); setNotice("Navigation saved. The public website now uses these changes.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save navigation."); }
    finally { setBusy(false); }
  }
  function selectGroup(g: NavigationGroup) {
    setGroupId(g.id); setScope(g.subgroups[0]?.id ?? "");
  }
  if (!canRead) return <AdminPage title="Navigation & groups"><p role="alert">Navigation read permission required.</p></AdminPage>;
  return <AdminPage title="Navigation & groups" description="Organize trips into website menus and choose featured packages."
    actions={<>
      <button className={secondary} disabled={busy || loading} onClick={() => {
        if (dirty && !window.confirm("Discard unsaved changes?")) return;
        setLoading(true); setNotice(""); setReload(n => n + 1);
      }}>Reload</button>
      <button className={primary} disabled={!editing || !dirty} onClick={save}><Save size={16}/>{busy ? "Saving…" : "Save changes"}</button>
    </>}>
    {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {notice && <p role="status" className="mb-4 rounded-lg bg-blue-50 p-3 text-blue-800">{notice}</p>}
    {dirty && <p className="mb-4 text-sm text-amber-700">Unsaved changes</p>}
    {loading ? <p>Loading navigation…</p> : config && <div className="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
      <aside className={panel + " h-fit p-4"}>
        <h2 className="mb-3 font-semibold">Website menu</h2>
        {config.groups.map((g, i) => <div key={g.id} draggable={editing}
          onDragStart={() => setDragIndex({ kind: "group", index: i })} onDragEnd={() => setDragIndex(null)}
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (dragIndex?.kind === "group") reorderGroup(dragIndex.index, i); setDragIndex(null); }}
          className={`mb-2 flex items-center gap-1 rounded-lg border p-2 ${groupId === g.id && scope !== "featured" ? "border-blue-300 bg-blue-50" : "border-slate-200"}`}>
          <GripVertical size={16} className="shrink-0 text-slate-400"/>
          <button className="min-w-0 flex-1 text-left text-sm" onClick={() => selectGroup(g)}>
            <span className="block truncate font-medium">{g.label}</span>
            <span className="text-xs text-slate-500">{g.enabled ? "Visible" : "Hidden"}</span>
          </button>
          <button aria-label="Move group up" disabled={!editing || i === 0} onClick={() => reorderGroup(i, i-1)}><ArrowUp size={15}/></button>
          <button aria-label="Move group down" disabled={!editing || i === 4} onClick={() => reorderGroup(i, i+1)}><ArrowDown size={15}/></button>
        </div>)}
        <div className="my-4 border-t pt-3 text-xs text-slate-500">Fixed links</div>
        <p className="text-sm leading-7 text-slate-500">About Us · Blog · Reviews · Contact Us</p>
        <button className={secondary + " mt-4 w-full"} onClick={() => { setScope("featured"); setQuery(""); }}>Homepage featured trips</button>
      </aside>
      <section className={panel + " min-w-0 p-5"}>
        {scope === "featured" ? <h2 className="mb-4 text-lg font-semibold">Homepage featured trips</h2> : group && <>
          <div className="mb-5 flex flex-wrap items-end gap-4">
            <label className="min-w-48 flex-1 text-sm font-medium">Group name
              <input className={field + " mt-1"} maxLength={70} disabled={!editing} value={group.label} onChange={e => changeGroup(g => ({ ...g, label: e.target.value }))}/>
            </label>
            <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" disabled={!editing} checked={group.enabled} onChange={e => changeGroup(g => ({ ...g, enabled: e.target.checked }))}/> Show in navigation</label>
          </div>
          <div className="mb-5 rounded-xl border border-slate-200 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{group.subgroups.length ? "Nested menu" : "Direct package menu"}</h3>
              <button className={secondary} disabled={!editing || group.subgroups.length >= 12} onClick={() => {
                const id = crypto.randomUUID();
                changeGroup(g => ({ ...g, package_ids: [], subgroups: [...g.subgroups, { id, label: "New subgroup", package_ids: g.package_ids }] }));
                setScope(id);
              }}><Plus size={15}/> Add subgroup</button>
            </div>
            {group.subgroups.map((s, i) => <div key={s.id} draggable={editing} onDragStart={() => setDragIndex({kind: "subgroup", index: i})} onDragEnd={() => setDragIndex(null)} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (editing && dragIndex?.kind === "subgroup") changeGroup(g => ({ ...g, subgroups: move(g.subgroups, dragIndex.index, i) })); setDragIndex(null); }} className={`mt-2 flex flex-wrap items-center gap-2 rounded-lg p-2 ${scope === s.id ? "bg-blue-50" : "bg-slate-50"}`}>
              <button className="text-xs font-semibold text-blue-700" onClick={() => setScope(s.id)}>{scope === s.id ? "Selected" : "Select"}</button>
              <input aria-label="Subgroup name" className={field + " min-w-28 flex-1"} disabled={!editing} maxLength={70} value={s.label} onChange={e => changeGroup(g => ({ ...g, subgroups: g.subgroups.map(x => x.id === s.id ? { ...x, label: e.target.value } : x) }))}/>
              <button aria-label="Move subgroup up" disabled={!editing || i === 0} onClick={() => changeGroup(g => ({ ...g, subgroups: move(g.subgroups, i, i-1) }))}><ArrowUp size={16}/></button>
              <button aria-label="Move subgroup down" disabled={!editing || i === group.subgroups.length-1} onClick={() => changeGroup(g => ({ ...g, subgroups: move(g.subgroups, i, i+1) }))}><ArrowDown size={16}/></button>
              <button aria-label="Remove subgroup" disabled={!editing} onClick={() => {
                if (!window.confirm("Remove this subgroup? Its packages will not be deleted.")) return;
                const remaining = group.subgroups.filter(x => x.id !== s.id);
                changeGroup(g => ({ ...g, subgroups: remaining, package_ids: remaining.length ? [] : s.package_ids }));
                setScope(remaining[0]?.id ?? "");
              }}><Trash2 size={16} className="text-red-600"/></button>
            </div>)}
          </div>
        </>}
        <h3 className="mb-2 text-sm font-semibold">Assigned packages ({selected.length})</h3>
        <div className="mb-5 space-y-2">
          {selected.map((id, i) => <div key={id} draggable={editing} onDragStart={() => setDragIndex({kind: "package", index: i})} onDragEnd={() => setDragIndex(null)} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (editing && dragIndex?.kind === "package") changeIds(move(selected, dragIndex.index, i)); setDragIndex(null); }} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-sm">
            <div className="min-w-0 flex-1"><span>{byId.get(id)?.title ?? "Unavailable package"}</span>{byId.get(id) && <div><PackageStatusBadge status={byId.get(id)!.status}/></div>}</div>
            <button aria-label="Move package up" disabled={!editing || i === 0} onClick={() => changeIds(move(selected, i, i-1))}><ArrowUp size={16}/></button>
            <button aria-label="Move package down" disabled={!editing || i === selected.length-1} onClick={() => changeIds(move(selected, i, i+1))}><ArrowDown size={16}/></button>
            <button aria-label="Remove package assignment" disabled={!editing} onClick={() => changeIds(selected.filter(x => x !== id))}><Trash2 size={16} className="text-red-600"/></button>
          </div>)}
          {!selected.length && <p className="text-sm text-slate-500">No packages assigned yet.</p>}
        </div>
        <label className="text-sm font-semibold">Find packages<input className={field + " mt-2"} value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by package title…"/></label>
        <div className="mt-2 max-h-80 overflow-y-auto rounded-lg border border-slate-200">
          {packages.filter(p => p.id === query || p.title.toLowerCase().includes(query.toLowerCase())).map(p => {
            const already = scope === "featured" ? selected.includes(p.id) : assigned.has(p.id);
            return <div key={p.id} className="flex items-center gap-2 border-b border-slate-100 p-3 text-sm">
              <span className="min-w-0 flex-1">{p.title}</span><PackageStatusBadge status={p.status}/>
              <button className={secondary} disabled={!editing || already || selected.length >= (scope === "featured" ? 24 : 100)}
                onClick={() => changeIds([...selected, p.id])}>{already ? "Assigned" : "Add"}</button>
            </div>;
          })}
        </div>
        <p className="mt-3 text-xs text-slate-500">Only published packages appear on the public website. Draft and archived assignments are retained.</p>
      </section>
    </div>}
  </AdminPage>;
}
