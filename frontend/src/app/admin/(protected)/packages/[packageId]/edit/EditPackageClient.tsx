"use client";
import PackageEditorTabs from "@/components/admin/PackageEditorTabs";
import { useGoToNextSection } from "@/components/admin/PackageNextSection";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";

import { useAdmin } from "@/components/admin/AdminContext";
import type { AdminPackageList } from "@/types/admin-package";

type AdminPackage = AdminPackageList["items"][number];

interface EditPackageProps {
    packageId: string;
}

export default function EditPackageClient({
    packageId,
}: EditPackageProps) {
    const staff = useAdmin();
    const goToNextSection = useGoToNextSection(packageId, "basic");

    const canEdit =
        staff.permissions.includes("packages.read") &&
        staff.permissions.includes("packages.update");

    const [pkg, setPkg] = useState<AdminPackage | null>(null);
    const [title, setTitle] = useState("");
    const [duration, setDuration] = useState("");

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const endpoint = `/api/admin/packages/${encodeURIComponent(packageId)}`;

    useEffect(() => {
        if (!canEdit) return;

        const controller = new AbortController();

        async function loadPackage() {
            try {
                const response = await fetch(endpoint, {
                    cache: "no-store",
                    signal: controller.signal,
                });

                if (controller.signal.aborted) return;

                if (response.status === 401) {
                    window.location.replace("/admin/login");
                    return;
                }

                const data = await response.json();

                if (controller.signal.aborted) return;

                if (!response.ok) {
                    setPkg(null);

                    setError(
                        typeof data.detail === "string"
                            ? data.detail
                            : "Unable to load the package."
                    );

                    return;
                }

                if (data.status !== "draft") {
                    setPkg(null);
                    setError("Only draft packages can be edited.");
                    return;
                }

                const packageData: AdminPackage = data;

                setPkg(packageData);
                setTitle(packageData.title);
                setDuration(String(packageData.duration_value));
                setError("");
            } catch {
                if (!controller.signal.aborted) {
                    setPkg(null);
                    setError("Unable to load the package.");
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        void loadPackage();

        return () => controller.abort();
    }, [endpoint, canEdit]);

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        if (!canEdit || !pkg || saving) return;

        setError("");
        setNotice("");

        const cleanedTitle = title.trim();
        const days = Number(duration);

        if (!cleanedTitle || cleanedTitle.length > 200) {
            setError("Enter a valid package title.");
            return;
        }

        if (
            !Number.isInteger(days) ||
            days < 1 ||
            days > 365
        ) {
            setError("Duration must be between 1 and 365 days.");
            return;
        }

        setSaving(true);

        try {
            const response = await fetch(endpoint, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    title: cleanedTitle,
                    duration_value: days,
                }),
            });

            if (response.status === 401) {
                window.location.replace("/admin/login");
                return;
            }

            const data = await response.json();

            if (!response.ok) {
                setError(
                    typeof data.detail === "string"
                        ? data.detail
                        : "Unable to save changes."
                );

                return;
            }

            const updated: AdminPackage = data;
            setPkg(updated);
            setTitle(updated.title);
            setDuration(String(updated.duration_value));
            setNotice("Basic information saved.");
            goToNextSection();
        } catch {
            setError(
                "Unable to confirm the update. Reload this editor to verify before retrying."
            );
        } finally {
            setSaving(false);
        }
    }

    if (!canEdit) {
        return (
            <main className="p-8">
                <p role="alert" className="text-red-700">
                    You do not have permission to edit packages.
                </p>

                <Link
                    href="/admin/packages"
                    className="mt-4 inline-block text-sky-800 underline"
                >
                    Return to packages
                </Link>
            </main>
        );
    }

    if (loading) {
        return (
            <main className="p-8 text-sm text-slate-500">
                Loading package...
            </main>
        );
    }

    if (!pkg) {
        return (
            <main className="p-8">
                <p role="alert" className="text-red-700">
                    {error || "Package not found."}
                </p>

                <Link
                    href="/admin/packages"
                    className="mt-4 inline-block text-sky-800 underline"
                >
                    Return to packages
                </Link>
            </main>
        );
    }

    const hasChanges =
        title.trim() !== pkg.title ||
        Number(duration) !== pkg.duration_value;

    function permitLeave() {
        return !saving && (!hasChanges || window.confirm("Leave without saving basic information?"));
    }

    return (
        <main className="package-editor mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-7 lg:px-9 lg:py-8">
            <Link
                href="/admin/packages"
                onClick={event => { if (!permitLeave()) event.preventDefault(); }}
                className="mb-6 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-sky-800"
            >
                <ArrowLeft size={16} />
                Packages
            </Link>

            <header className="mb-8 flex items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">
                        {pkg.title}
                    </h1>

                    <p className="mt-1 text-sm text-slate-500">
                        Update your package information.
                    </p>
                </div>

                <span className="rounded bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-700">
                    Draft
                </span>
            </header>
            <div onClickCapture={event => {
                if ((event.target as HTMLElement).closest("a") && !permitLeave()) {
                    event.preventDefault();
                    event.stopPropagation();
                }
            }}>
                <PackageEditorTabs packageId={packageId} active="basic" />
            </div>

            <form
                onSubmit={handleSubmit}
                className="rounded-2xl border border-slate-200 bg-white"
            >
                <div className="rounded-t-2xl border-b border-slate-100 bg-slate-50/70 px-6 py-4 font-semibold text-slate-900">Basic information</div>
                <div className="space-y-6 p-6">
                    <div>
                        <label
                            htmlFor="title"
                            className="mb-2 block text-sm font-medium text-slate-700"
                        >
                            Package title *
                        </label>

                        <input
                            id="title"
                            type="text"
                            value={title}
                            maxLength={200}
                            required
                            disabled={saving}
                            onChange={(event) => {
                                setTitle(event.target.value);
                                setNotice("");
                            }}
                            className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-sky-700"
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="duration"
                            className="mb-2 block text-sm font-medium text-slate-700"
                        >
                            Duration *
                        </label>

                        <div className="flex max-w-xs">
                            <input
                                id="duration"
                                type="number"
                                min={1}
                                max={365}
                                step={1}
                                required
                                value={duration}
                                disabled={saving}
                                onChange={(event) => {
                                    setDuration(event.target.value);
                                    setNotice("");
                                }}
                                className="min-w-0 flex-1 rounded-l-md border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-sky-700"
                            />

                            <span className="rounded-r-md border border-l-0 border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-600">
                                Days
                            </span>
                        </div>
                    </div>

                    <div>
                        <label
                            htmlFor="slug"
                            className="mb-2 block text-sm font-medium text-slate-700"
                        >
                            Package URL
                        </label>

                        <input
                            id="slug"
                            type="text"
                            value={`/trips/${pkg.slug}`}
                            readOnly
                            className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-500"
                        />

                        <p className="mt-2 text-xs text-slate-500">
                            Changing the package title does not change its URL.
                        </p>
                    </div>

                    {notice && (
                        <p role="status" className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>
                    )}
                    {error && (
                        <div
                            role="alert"
                            className="rounded-md bg-red-50 p-3 text-sm text-red-700"
                        >
                            {error}
                        </div>
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 p-4">
                    <Link href={`/admin/packages/${encodeURIComponent(packageId)}/content`} onClick={event => { if (!permitLeave()) event.preventDefault(); }} className="mr-auto text-sm font-medium text-sky-800">Continue to overview →</Link>
                    {!saving && (
                        <Link
                            href="/admin/packages"
                            onClick={event => { if (!permitLeave()) event.preventDefault(); }}
                            className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700"
                        >
                            Return to packages
                        </Link>
                    )}

                    <button
                        type="submit"
                        disabled={saving || !hasChanges}
                        className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                        {saving ? "Saving..." : "Save & continue"}
                    </button>
                </div>
            </form>
        </main>
    );
}