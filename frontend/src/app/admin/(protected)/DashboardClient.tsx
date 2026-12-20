"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Archive, CalendarDays, CircleDollarSign, FileText, Globe, Package, Plus, Users, TrendingUp } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminContext";
import { AdminPage, PackageStatusBadge, formatAdminDate, panel, primary, secondary } from "@/components/admin/admin-ui";
import type { AdminPackageList, AdminPackage, PackageStatus } from "@/types/admin-package";

const statuses = ["published", "draft", "archived"] as const;
type CountData = Record<PackageStatus, number>;

export default function AdminDashboardPage() {
  const staff = useAdmin();
  const router = useRouter();
  const canRead = staff.permissions.includes("packages.read");
  const [data, setData] = useState<{ counts: CountData; recent: AdminPackage[] } | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    async function load() {
      try {
        const lists = await Promise.all(statuses.map(async status => {
          const response = await fetch(`/api/admin/packages?status=${status}&limit=5`, { cache: "no-store", signal: controller.signal });
          if (response.status === 401) {
            if (!controller.signal.aborted) router.replace("/admin/login");
            throw new Error("Session expired.");
          }
          if (!response.ok) throw new Error("Unable to load package statistics.");
          return await response.json() as AdminPackageList;
        }));
        if (controller.signal.aborted) return;
        const [published, draft, archived] = lists;
        setData({
          counts: { published: published.total, draft: draft.total, archived: archived.total },
          recent: [...published.items, ...draft.items].sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id.localeCompare(a.id)).slice(0, 5),
        });
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to load dashboard.");
      }
    }
    void load();
    return () => controller.abort();
  }, [canRead, router, attempt]);

  const counts = data?.counts;
  const active = counts ? counts.published + counts.draft : null;
  const total = counts ? counts.published + counts.draft + counts.archived : null;
  const metrics = [
    { name: "Active packages", value: active, icon: Package, color: "bg-blue-50 text-blue-700", href: "/admin/packages" },
    { name: "Published", value: counts?.published ?? null, icon: Globe, color: "bg-emerald-50 text-emerald-700", href: "/admin/packages?status=published" },
    { name: "Drafts", value: counts?.draft ?? null, icon: FileText, color: "bg-amber-50 text-amber-700", href: "/admin/packages?status=draft" },
    { name: "Archived", value: counts?.archived ?? null, icon: Archive, color: "bg-slate-100 text-slate-600", href: "/admin/archives" },
  ];
  const statusColors = { published: "bg-blue-600", draft: "bg-amber-400", archived: "bg-slate-300" };
  const loading = canRead && !data && !error;

  return (
    <AdminPage title="Dashboard" description={`Welcome back, ${staff.display_name}. Here’s an overview of your travel business.`} actions={<>
      {canRead && <Link href="/admin/packages" className={secondary}>View packages <ArrowUpRight size={15}/></Link>}
      {staff.permissions.includes("packages.create") && <Link href="/admin/packages/new" className={primary}><Plus size={17}/> New package</Link>}
    </>}>
      {canRead && <>
        {error && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}<button type="button" className="font-semibold underline" onClick={() => { setError(""); setData(null); setAttempt(n => n + 1); }}>Retry</button></div>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
          {metrics.map(({ name, value, icon: Icon, color, href }) => <Link href={href} key={name} className={`${panel} group p-5 transition hover:border-blue-300`}>
            <div className="flex items-center justify-between gap-3"><p className="text-sm font-medium text-slate-600">{name}</p><span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${color}`}><Icon size={20}/></span></div>
            <div className="mt-2 flex items-end justify-between"><p className="text-[32px] leading-none font-semibold tracking-tight tabular-nums text-slate-900">{loading ? "…" : value === null ? "—" : value.toLocaleString()}</p><ArrowUpRight size={17} className="text-slate-400 group-hover:text-blue-700"/></div>
          </Link>)}
        </div>
      </>}
      <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className={`${panel} p-5 sm:p-6`}>
          <header className="flex flex-wrap items-start justify-between gap-2">
            <div><h2 className="font-semibold text-slate-900">Revenue overview</h2><p className="mt-1 text-xs text-slate-500">Payments received by month</p></div>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-600">Not connected</span>
          </header>
          <div className="mt-5 grid grid-cols-3 divide-x divide-slate-200 rounded-xl bg-slate-50 py-4">
            {[{ label: "Revenue", icon: CircleDollarSign }, { label: "Bookings", icon: CalendarDays }, { label: "Customers", icon: Users }].map(({ label, icon: Metric }) => {
              return <div key={label} className="min-w-0 px-3 sm:px-4"><Metric size={17} className="mb-2 text-slate-400"/><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-semibold text-slate-700">—</p></div>;
            })}
          </div>
          <div className="relative mt-5 flex h-40 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_39px,#e2e8f0_39px,#e2e8f0_40px)]">
            <div className="max-w-xs rounded-xl border border-slate-200 bg-white p-4 text-center shadow-sm"><TrendingUp size={22} className="mx-auto text-blue-700"/><p className="mt-2 text-sm font-medium text-slate-800">Revenue tracking is not set up</p><p className="mt-1 text-xs leading-5 text-slate-500">Booking and payment records will populate this chart.</p></div>
          </div>
        </section>
        <section className={`${panel} p-5 sm:p-6`}>
          <div className="flex items-start justify-between"><div><h2 className="font-semibold text-slate-900">Package portfolio</h2><p className="mt-1 text-xs text-slate-500">Publication status</p></div><Package size={20} className="text-slate-400"/></div>
          <div className="mt-6"><p className="text-3xl font-semibold tracking-tight text-slate-900">{total === null ? "—" : total.toLocaleString()}</p><p className="mt-1 text-xs text-slate-500">Total packages, including archived</p></div>
          <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
            {counts && !!total && statuses.map(status => <span key={status} className={statusColors[status]} style={{ width: `${counts[status] / total * 100}%` }}/>)}
          </div>
          <div className="mt-4 divide-y divide-slate-100">{statuses.map(status => <div key={status} className="flex items-center justify-between py-3 text-sm"><div className="flex items-center gap-2.5"><span className={`size-2.5 rounded-full ${statusColors[status]}`}/><span className="capitalize text-slate-600">{status}</span></div><strong className="tabular-nums text-slate-800">{counts?.[status] ?? "—"}</strong></div>)}</div>
        </section>
      </div>
      <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {canRead && <section className={`${panel} overflow-hidden`}>
          <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-5"><div><h2 className="font-semibold text-slate-900">Recently updated packages</h2><p className="mt-1 text-xs text-slate-500">Latest changes to your active trips</p></div><Link href="/admin/packages" className="shrink-0 text-xs font-semibold text-blue-700 hover:underline">View all</Link></header>
          {data?.recent.length ? <div className="divide-y divide-slate-100">{data.recent.map(pkg => <Link className="flex items-center gap-3 px-5 py-4 hover:bg-slate-50" key={pkg.id} href={`/admin/packages/${pkg.id}/status`}>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Package size={19}/></span>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900">{pkg.title}</p><p className="mt-1 text-xs text-slate-500">{pkg.duration_value} {pkg.duration_unit} · {formatAdminDate(pkg.updated_at)}</p></div>
            <PackageStatusBadge status={pkg.status}/><ArrowUpRight size={15} className="hidden shrink-0 text-slate-400 sm:block"/>
          </Link>)}</div> : <p className="p-8 text-center text-sm text-slate-500">{loading ? "Loading packages…" : error ? "Package data unavailable." : "No active packages yet."}</p>}
        </section>}
        <section className={`${panel} p-5 sm:p-6`}>
          <h2 className="font-semibold text-slate-900">Top packages</h2>
          <p className="mt-1 text-xs text-slate-500">Ranked by confirmed bookings</p>
          <div className="flex min-h-44 flex-col items-center justify-center gap-3 text-center">
            <span className="flex size-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><TrendingUp size={24}/></span>
            <p className="max-w-xs text-sm text-slate-500">Package rankings will be available once booking records are connected.</p>
          </div>
          <Link href="/admin/bookings" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline">Bookings & reservations <ArrowUpRight size={15}/></Link>
        </section>
      </div>
    </AdminPage>
  );
}
