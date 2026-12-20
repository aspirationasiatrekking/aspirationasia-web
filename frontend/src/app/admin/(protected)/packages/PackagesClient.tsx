"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Archive, ChevronLeft, ChevronRight, Eye, Package, Pencil, Plus, Search, Settings2 } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminContext";
import { AdminPage, PackageStatusBadge, formatAdminDate, panel, primary, secondary } from "@/components/admin/admin-ui";
import type { AdminPackageList } from "@/types/admin-package";

const PAGE_SIZE = 10;
type ActiveStatus = "active" | "published" | "draft";
type ListStatus = ActiveStatus | "archived";

export default function AdminPackagesPage({ archived = false }: { archived?: boolean }) {
  const params = useSearchParams();
  const requested = params.get("status");
  const status: ListStatus = archived ? "archived" : requested === "published" || requested === "draft" ? requested : "active";
  return <PackageDirectory key={status + String(archived)} archived={archived} initialStatus={status}/>;
}

function PackageDirectory({ archived, initialStatus }: { archived: boolean; initialStatus: ListStatus }) {
  const router = useRouter();
  const staff = useAdmin();
  const canRead = staff.permissions.includes("packages.read");
  const [result, setResult] = useState<AdminPackageList | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState({ search: "", status: initialStatus, offset: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    async function load() {
      try {
        const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(query.offset), status: query.status });
        if (query.search) params.set("search", query.search);
        const response = await fetch(`/api/admin/packages?${params}`, { cache: "no-store", signal: controller.signal });
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          router.replace("/admin/login");
          return;
        }
        if (!response.ok) throw new Error(response.status === 403 ? "You do not have access to packages." : "Unable to load packages.");
        const data = await response.json() as AdminPackageList;
        if (!controller.signal.aborted) setResult(data);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load packages.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [query, router, canRead]);

  function updateQuery(next: typeof query) {
    setLoading(true);
    setError("");
    setQuery(next);
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateQuery({ ...query, search: searchInput.trim(), offset: 0 });
  }

  if (!canRead) return <AdminPage title={archived ? "Archives" : "Packages"}><p role="alert" className="text-sm text-red-700">Package read permission required.</p></AdminPage>;

  const total = result?.total ?? 0;
  const tabs: { label: string; status: ActiveStatus }[] = [{ label: "All packages", status: "active" }, { label: "Published", status: "published" }, { label: "Drafts", status: "draft" }];
  const EmptyIcon = archived ? Archive : Package;

  return <AdminPage title={archived ? "Archives" : "Packages"} description={archived ? "Archived trips are hidden from the public website. Restore them as drafts when needed." : "Manage published trips and drafts from one place."} actions={<>
    <Link href={archived ? "/admin/packages" : "/admin/archives"} className={secondary}>{archived ? <Package size={16}/> : <Archive size={16}/>} {archived ? "Active packages" : "View archives"}</Link>
    {!archived && staff.permissions.includes("packages.create") && <Link href="/admin/packages/new" className={primary}><Plus size={17}/> New package</Link>}
  </>}>
    <section className={`${panel} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-4 py-4 sm:px-6">
        {!archived ? <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1" aria-label="Package status filters">
          {tabs.map(tab => <button key={tab.status} type="button" aria-pressed={query.status === tab.status} onClick={() => updateQuery({ ...query, status: tab.status, offset: 0 })} className={`rounded-md px-3 py-2 text-xs font-semibold transition sm:text-sm ${query.status === tab.status ? "bg-white text-blue-800 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{tab.label}</button>)}
        </div> : <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800"><Archive size={17}/> Archived packages</span>}
        <form onSubmit={search} className="flex w-full max-w-sm items-center gap-2 sm:w-auto">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3 focus-within:border-blue-600"><Search size={17} className="shrink-0 text-slate-400"/><input type="search" aria-label="Search packages" placeholder="Search by name or slug" maxLength={200} value={searchInput} onChange={e => setSearchInput(e.target.value)} className="min-w-0 w-full py-2.5 text-sm text-slate-800 outline-none"/></label>
          <button type="submit" className={secondary}>Search</button>
        </form>
      </div>
      {loading ? <div role="status" className="space-y-4 p-6">{Array.from({length: 4}, (_, i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100"/>)}<span className="sr-only">Loading packages</span></div> : error ? <div role="alert" className="p-10 text-center text-sm text-red-700">{error}<button type="button" onClick={() => updateQuery({ ...query })} className="ml-3 underline">Retry</button></div> : !result?.items.length ? (
        <div className="flex min-h-56 flex-col items-center justify-center gap-3 p-8 text-center"><span className="flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500"><EmptyIcon size={26}/></span><h2 className="font-semibold text-slate-800">{query.search ? "No matching packages" : archived ? "No archived packages" : "No packages in this view"}</h2><p className="text-sm text-slate-500">{query.search ? "Try a different search term." : archived ? "Packages will appear here after archiving." : "Create a package or choose another status."}</p>{query.search && <button className={secondary} type="button" onClick={() => { setSearchInput(""); updateQuery({ ...query, search: "", offset: 0 }); }}>Clear search</button>}{!archived && !query.search && staff.permissions.includes("packages.create") && <Link href="/admin/packages/new" className={primary}><Plus size={16}/> New package</Link>}</div>
      ) : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th scope="col" className="px-5 py-3.5 font-semibold">Package</th><th scope="col" className="px-4 py-3.5 font-semibold">Duration</th><th scope="col" className="px-4 py-3.5 font-semibold">Status</th><th scope="col" className="px-4 py-3.5 font-semibold">Updated</th><th scope="col" className="px-5 py-3.5 text-right font-semibold">Actions</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{result.items.map(pkg => {
          const base = `/admin/packages/${encodeURIComponent(pkg.id)}`;
          const editable = pkg.status === "draft" && staff.permissions.includes("packages.update");
          return <tr key={pkg.id} className="hover:bg-slate-50/70">
            <td className="min-w-52 px-5 py-4"><div className="flex items-center gap-3"><span className="hidden size-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 sm:flex"><Package size={19}/></span><div className="min-w-0"><Link href={base + (editable ? "/edit" : "/status")} className="font-semibold leading-5 text-slate-900 hover:text-blue-800">{pkg.title}</Link><p className="mt-1 max-w-56 truncate text-xs text-slate-400">{pkg.slug}</p></div></div></td>
            <td className="whitespace-nowrap px-4 py-4 text-slate-600">{pkg.duration_value} {pkg.duration_unit}</td>
            <td className="px-4 py-4"><PackageStatusBadge status={pkg.status}/></td>
            <td className="whitespace-nowrap px-4 py-4 text-slate-600">{formatAdminDate(pkg.updated_at)}</td>
            <td className="px-5 py-4"><div className="flex items-center justify-end gap-2 whitespace-nowrap">
              <Link href={base + "/preview"} aria-label={`Preview ${pkg.title}`} title="Preview" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:border-blue-400 hover:text-blue-800"><Eye size={16}/></Link>
              <Link href={base + "/status"} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-800"><Settings2 size={15}/>{archived ? "Manage / restore" : "Manage"}</Link>
              {editable && <Link href={base + "/edit"} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800"><Pencil size={15}/> Edit</Link>}
            </div></td>
          </tr>;
        })}</tbody>
      </table></div>}
      {!loading && !error && result && <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4"><p className="text-sm text-slate-500">{total === 0 ? "0 packages" : `Showing ${query.offset+1}–${Math.min(query.offset + PAGE_SIZE, total)} of ${total}`}</p><div className="flex items-center gap-2"><button type="button" aria-label="Previous page" className={secondary} disabled={!query.offset} onClick={() => updateQuery({ ...query, offset: Math.max(0, query.offset - PAGE_SIZE) })}><ChevronLeft size={16}/></button><button type="button" aria-label="Next page" className={secondary} disabled={query.offset + PAGE_SIZE >= total} onClick={() => updateQuery({ ...query, offset: query.offset + PAGE_SIZE })}><ChevronRight size={16}/></button></div></footer>}
    </section>
  </AdminPage>;
}
