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

import {
    LayoutDashboard,
    Package,
    LogOut,
    MountainSnow,
    Menu,
    X,
} from "lucide-react";

import { AdminContext } from "./AdminContext";
import { createClient } from "@/lib/supabase/client";
import type { StaffProfile } from "@/types/staff";

const navigation = [
    {
        label: "Dashboard",
        href: "/admin",
        icon: LayoutDashboard,
        permission: "admin.access",
    },
    {
        label: "Packages",
        href: "/admin/packages",
        icon: Package,
        permission: "packages.read",
    },
];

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

    const visibleNavigation = navigation.filter(
        (item) =>
            staff.permissions.includes(item.permission)
    );

    return (
        <AdminContext.Provider value={staff}>

            <div className="flex min-h-screen bg-slate-50">

                {/* Mobile backdrop */}
                {mobileOpen && (
                    <button
                        type="button"
                        aria-label="Close navigation"
                        onClick={() => setMobileOpen(false)}
                        className="fixed inset-0 z-40 bg-black/30 lg:hidden"
                    />
                )}

                {/* Sidebar */}
                <aside
                    className={`fixed inset-y-0 left-0 z-50 flex w-60 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${mobileOpen
                        ? "translate-x-0"
                        : "-translate-x-full"
                        }`}
                >

                    <div className="flex h-20 items-center gap-3 border-b border-slate-200 px-5">
                        <MountainSnow
                            size={28}
                            className="text-sky-800"
                        />

                        <div>
                            <p className="font-semibold text-slate-900">
                                Aspiration Asia
                            </p>

                            <p className="text-xs text-slate-500">
                                Administration
                            </p>
                        </div>

                        <button
                            type="button"
                            aria-label="Close sidebar"
                            onClick={() => setMobileOpen(false)}
                            className="ml-auto lg:hidden"
                        >
                            <X size={18} />
                        </button>
                    </div>

                    <nav
                        aria-label="Admin navigation"
                        className="flex-1 space-y-1 p-3"
                    >
                        {visibleNavigation.map((item) => {
                            const Icon = item.icon;

                            const active =
                                item.href === "/admin"
                                    ? pathname === item.href
                                    : pathname === item.href ||
                                    pathname.startsWith(
                                        `${item.href}/`
                                    );

                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setMobileOpen(false)}
                                    aria-current={
                                        active ? "page" : undefined
                                    }
                                    className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${active
                                        ? "bg-sky-50 text-sky-900"
                                        : "text-slate-600 hover:bg-slate-100"
                                        }`}
                                >
                                    <Icon size={18} />
                                    {item.label}
                                </Link>
                            );
                        })}
                    </nav>

                    {/* Staff account */}
                    <div className="border-t border-slate-200 p-4">

                        <p className="truncate text-sm font-semibold text-slate-800">
                            {staff.display_name}
                        </p>

                        <p className="truncate text-xs text-slate-500">
                            {staff.email}
                        </p>

                        <button
                            type="button"
                            onClick={handleSignOut}
                            disabled={signingOut}
                            className="mt-4 flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-red-600 disabled:opacity-50"
                        >
                            <LogOut size={16} />

                            {signingOut
                                ? "Signing out..."
                                : "Sign out"}
                        </button>

                    </div>
                </aside>

                {/* Main area */}
                <div className="min-w-0 flex-1">

                    <header className="flex h-16 items-center gap-4 border-b border-slate-200 bg-white px-6">

                        <button
                            type="button"
                            aria-label="Open navigation"
                            aria-expanded={mobileOpen}
                            onClick={() => setMobileOpen(true)}
                            className="lg:hidden"
                        >
                            <Menu size={22} />
                        </button>

                        <p className="text-sm font-medium text-slate-700">
                            Staff Administration
                        </p>

                        <Link
                            href="/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ml-auto text-sm text-sky-800 hover:underline"
                        >
                            View website
                        </Link>

                    </header>

                    {error && (
                        <div
                            role="alert"
                            className="m-4 rounded-md bg-red-50 p-3 text-sm text-red-700"
                        >
                            {error}
                        </div>
                    )}

                    {children}

                </div>
            </div>
        </AdminContext.Provider>
    );
}