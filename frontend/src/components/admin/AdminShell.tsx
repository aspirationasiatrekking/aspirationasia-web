"use client";

import Link from "next/link";
import {
    usePathname,
    useRouter,
} from "next/navigation";

import {
    useEffect,
    useState,
    type ReactNode,
} from "react";

import { LayoutDashboard, PanelsTopLeft, Package, Network, Archive, Users, UserRound, CalendarDays, Settings, LogOut, MountainSnow, Menu, X, ExternalLink, ChevronRight, ShieldCheck } from "lucide-react";

import { AdminContext } from "./AdminContext";
import { createClient } from "@/lib/supabase/client";
import type { StaffProfile } from "@/types/staff";

const navigation = [
    { label: "Dashboard", href: "/admin", icon: LayoutDashboard, permission: "admin.access", group: "Overview" },
    { label: "Packages", href: "/admin/packages", icon: Package, permission: "packages.read", group: "Travel" },
    { label: "Homepage CMS", href: "/admin/homepage", icon: PanelsTopLeft, permission: "homepage.read", group: "Travel" },
    { label: "Navigation & groups", href: "/admin/navigation", icon: Network, permission: "navigation.read", group: "Travel" },
    { label: "Archives", href: "/admin/archives", icon: Archive, permission: "packages.read", group: "Travel" },
    { label: "Bookings & reservations", href: "/admin/bookings", icon: CalendarDays, permission: "bookings.read", group: "Operations" },
    { label: "Customers", href: "/admin/customers", icon: Users, permission: "customers.read", group: "Operations" },
    { label: "Employees", href: "/admin/employees", icon: UserRound, permission: "staff.read", group: "Operations" },
    { label: "Settings", href: "/admin/settings", icon: Settings, permission: "admin.access", group: "Administration" },
] as const;

const groups = ["Overview", "Travel", "Operations", "Administration"] as const;

interface AdminShellProps {
    children: ReactNode;
}

export default function AdminShell({
    children,
}: AdminShellProps) {
    const router = useRouter();
    const pathname = usePathname();

    const [staff, setStaff] =
        useState<StaffProfile | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [signingOut, setSigningOut] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);

    useEffect(() => {
        const controller = new AbortController();

        async function loadStaff() {
            try {
                const response = await fetch("/api/admin/me", {
                    cache: "no-store",
                    signal: controller.signal,
                });

                if (controller.signal.aborted) return;

                if (response.status === 401) {
                    router.replace("/admin/login");
                    return;
                }

                if (response.status === 403) {
                    setError(
                        "Staff access denied or MFA verification required."
                    );
                    return;
                }

                if (!response.ok) {
                    throw new Error("Admin service unavailable.");
                }

                const profile: StaffProfile =
                    await response.json();

                if (!controller.signal.aborted) {
                    setStaff(profile);
                }
            } catch {
                if (!controller.signal.aborted) {
                    setError("Unable to verify staff access.");
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        void loadStaff();

        return () => controller.abort();
    }, [router]);

    async function handleSignOut() {
        if (signingOut) return;

        setSigningOut(true);
        setError("");

        try {
            const supabase = createClient();

            const { error: signOutError } =
                await supabase.auth.signOut({
                    scope: "local",
                });

            if (signOutError) {
                throw new Error("Sign out failed.");
            }

            window.location.replace("/admin/login");
        } catch {
            setError("Unable to sign out. Try again.");
            setSigningOut(false);
        }
    }

    if (loading || signingOut) {
        return (
            <div className="flex min-h-screen items-center justify-center">
                <p className="text-sm text-slate-500">
                    {signingOut
                        ? "Signing out..."
                        : "Verifying staff access..."}
                </p>
            </div>
        );
    }

    if (!staff) {
        return (
            <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">

                <p role="alert" className="text-sm text-red-700">
                    {error || "Authentication required."}
                </p>

                <Link
                    href="/admin/mfa"
                    className="text-sm text-sky-800 underline"
                >
                    Verify authentication
                </Link>

                <button
                    onClick={handleSignOut}
                    disabled={signingOut}
                    className="text-sm text-slate-500 underline"
                >
                    Sign out
                </button>

            </div>
        );
    }

    const visibleNavigation = navigation.filter(item => staff.permissions.includes(item.permission));
    const current = visibleNavigation.find(item => item.href === "/admin" ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/"));
    const initials = staff.display_name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join("") || "AA";

    return (
        <AdminContext.Provider value={staff}>
            <div className="flex min-h-screen bg-[#f4f6f8] text-slate-900">
                {mobileOpen && <button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"/>}
                <aside className={`fixed inset-y-0 left-0 z-50 flex w-[252px] shrink-0 flex-col overflow-y-auto bg-[#102b4c] text-slate-300 shadow-xl transition-transform lg:sticky lg:top-0 lg:h-dvh lg:visible lg:translate-x-0 lg:shadow-none ${mobileOpen ? "visible translate-x-0" : "invisible -translate-x-full"}`}>
                    <div className="flex min-h-20 items-center gap-3 px-5">
                        <Link href="/admin" onClick={() => setMobileOpen(false)} className="flex min-w-0 items-center gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-500 text-white"><MountainSnow size={25}/></span>
                            <div className="min-w-0">
                                <p className="text-[15px] font-semibold tracking-wide text-white">Aspiration Asia</p>
                                <p className="mt-0.5 text-[11px] text-slate-400">Staff workspace</p>
                            </div>
                        </Link>
                        <button type="button" aria-label="Close sidebar" onClick={() => setMobileOpen(false)} className="ml-auto rounded p-1 lg:hidden"><X size={18}/></button>
                    </div>
                    <nav aria-label="Admin navigation" className="flex-1 space-y-6 px-3 py-5">
                        {groups.map(group => {
                            const items = visibleNavigation.filter(item => item.group === group);
                            if (!items.length) return null;
                            return <div key={group}>
                                <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">{group}</p>
                                <div className="space-y-1">
                                    {items.map(item => {
                                        const Icon = item.icon;
                                        const active = current?.href === item.href;
                                        return <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)} aria-current={active ? (pathname === item.href ? "page" : "location") : undefined} className={`relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-300 ${active ? "bg-blue-500/15 text-blue-200" : "text-slate-300 hover:bg-white/10 hover:text-white"}`}>
                                            {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-blue-300"/>}
                                            <Icon size={18} className="shrink-0"/><span>{item.label}</span>
                                        </Link>;
                                    })}
                                </div>
                            </div>;
                        })}
                    </nav>
                    <div className="border-t border-white/10 p-4">
                        <div className="flex items-center gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold text-white">{initials}</span>
                            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-white">{staff.display_name}</p><p className="truncate text-xs text-slate-400">{staff.email}</p></div>
                        </div>
                        <button type="button" onClick={handleSignOut} disabled={signingOut} className="mt-4 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-300 hover:bg-white/10 hover:text-white"><LogOut size={16}/> Sign out</button>
                    </div>
                </aside>
                <div className="min-w-0 flex-1">
                    <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-7 lg:px-9">
                        <button type="button" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)} className="rounded-lg border border-slate-200 p-2 text-slate-600 lg:hidden"><Menu size={20}/></button>
                        <div className="flex min-w-0 items-center gap-2 text-sm"><span className="hidden text-slate-400 sm:inline">Workspace</span><ChevronRight size={14} className="hidden shrink-0 text-slate-400 sm:block"/><span className="truncate font-medium text-slate-800">{current?.label ?? "Administration"}</span></div>
                        <div className="ml-auto flex shrink-0 items-center gap-3 sm:gap-5">
                            <Link href="/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-800" aria-label="View public website"><ExternalLink size={16}/><span className="hidden sm:inline">View website</span></Link>
                            <span className="hidden items-center gap-1.5 text-xs text-blue-800 xl:flex"><ShieldCheck size={15}/> Staff access</span>
                            <Link href="/admin/settings" aria-label="Account settings" className="flex size-9 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-800 ring-1 ring-blue-100">{initials}</Link>
                        </div>
                    </header>
                    {error && <div role="alert" className="m-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
                    {children}
                </div>
            </div>
        </AdminContext.Provider>
    );
}
