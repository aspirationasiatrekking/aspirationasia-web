"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { ArrowLeft } from "lucide-react";

import { useAdmin } from "@/components/admin/AdminContext";

export default function CreatePackageClient() {
    const router = useRouter();
    const staff = useAdmin();

    const [title, setTitle] = useState("");
    const [duration, setDuration] = useState("");

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        if (loading) return;

        setError("");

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

        setLoading(true);

        try {
            const response = await fetch(
                "/api/admin/packages",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        title: cleanedTitle,
                        duration_value: days,
                    }),
                }
            );

            if (response.status === 401) {
                window.location.replace("/admin/login");
                return;
            }

            const data = await response.json();

            if (!response.ok) {
                setError(
                    typeof data.detail === "string"
                        ? data.detail
                        : "Unable to create package."
                );

                return;
            }

            setTitle("");
            setDuration("");
            setError("");

            router.replace("/admin/packages");
        } catch {
            setError(
                "Unable to confirm creation. Check the package list before retrying."
            );
        } finally {
            setLoading(false);
        }
    }

    if (!staff.permissions.includes("packages.create")) {
        return (
            <main className="p-8">
                <p role="alert" className="text-red-700">
                    You do not have permission to create packages.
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

    return (
        <main className="mx-auto max-w-3xl p-6 lg:p-8">

            <Link
                href="/admin/packages"
                className="mb-6 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-sky-800"
            >
                <ArrowLeft size={16} />
                Packages
            </Link>

            <header className="mb-8">
                <h1 className="text-2xl font-semibold text-slate-900">
                    Create package
                </h1>

                <p className="mt-1 text-sm text-slate-500">
                    Enter the basic information for your new package.
                </p>
            </header>

            <form
                onSubmit={handleSubmit}
                className="rounded-lg border border-slate-200 bg-white"
            >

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
                            onChange={(event) =>
                                setTitle(event.target.value)
                            }
                            maxLength={200}
                            required
                            disabled={loading}
                            placeholder="e.g. Everest Base Camp Trek - 10 Days"
                            className="w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-sky-700"
                        />

                        <p className="mt-2 text-xs text-slate-500">
                            The URL slug will be generated automatically.
                        </p>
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
                                disabled={loading}
                                onChange={(event) =>
                                    setDuration(event.target.value)
                                }
                                className="min-w-0 flex-1 rounded-l-md border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-sky-700"
                            />

                            <span className="rounded-r-md border border-l-0 border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-600">
                                Days
                            </span>
                        </div>
                    </div>

                    <div>
                        <p className="mb-2 text-sm font-medium text-slate-700">
                            Status
                        </p>

                        <span className="rounded bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700">
                            Draft
                        </span>

                        <p className="mt-2 text-xs text-slate-500">
                            New packages are not visible on the public website.
                        </p>
                    </div>

                    {error && (
                        <div
                            role="alert"
                            className="rounded-md bg-red-50 p-3 text-sm text-red-700"
                        >
                            {error}
                        </div>
                    )}

                </div>

                <div className="flex justify-end gap-3 border-t border-slate-200 p-4">

                    <Link
                        href="/admin/packages"
                        className="rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700"
                    >
                        Cancel
                    </Link>

                    <button
                        type="submit"
                        disabled={loading}
                        className="rounded-md bg-sky-800 px-4 py-2 text-sm font-medium text-white hover:bg-sky-900 disabled:opacity-50"
                    >
                        {loading ? "Creating..." : "Create package"}
                    </button>

                </div>
            </form>

        </main>
    );
}