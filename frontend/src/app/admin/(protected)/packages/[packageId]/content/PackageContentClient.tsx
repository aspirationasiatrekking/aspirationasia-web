"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { JSONContent } from "@tiptap/core";
import PackageEditorTabs from "@/components/admin/PackageEditorTabs";
import { useGoToNextSection } from "@/components/admin/PackageNextSection";
import {
    ArrowLeft,
    ArrowUp,
    ArrowDown,
    Trash2,
    Plus,
    Globe,
    MapPin,
    Mountain,
    Gauge,
    Bed,
    Utensils,
    Route,
    Sun,
    CalendarDays,
    Clock,
    Footprints,
    Users,
    Plane,
    Backpack,
    Compass,
    Wallet,
    ShieldCheck,
    Info,
    Camera,
    Tent,
} from "lucide-react";

import { useAdmin } from "@/components/admin/AdminContext";
import RichTextEditor from "@/components/admin/RichTextEditor";

import type {
    PackageContent,
    TripFact,
} from "@/types/package-content";

const FACT_ICONS = {
    globe: Globe,
    "map-pin": MapPin,
    mountain: Mountain,
    gauge: Gauge,
    bed: Bed,
    utensils: Utensils,
    route: Route,
    sun: Sun,
    "calendar-days": CalendarDays,
    clock: Clock,
    footprints: Footprints,
    users: Users,
    plane: Plane,
    backpack: Backpack,
    compass: Compass,
    wallet: Wallet,
    "shield-check": ShieldCheck,
    info: Info,
    camera: Camera,
    tent: Tent,
};

type FactRow = TripFact & {
    rowId: string;
};

const EMPTY_OVERVIEW: JSONContent = {
    type: "doc",
    content: [{ type: "paragraph" }],
};

const INPUT_CLASS =
    "w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-sky-700 disabled:bg-slate-50";

export default function PackageContentClient({
    packageId,
}: {
    packageId: string;
}) {
    const staff = useAdmin();
    const goToNextSection = useGoToNextSection(packageId, "overview");

    const canEdit =
        staff.permissions.includes("packages.read") &&
        staff.permissions.includes("packages.update");

    const [packageTitle, setPackageTitle] = useState("");
    const [description, setDescription] = useState("");
    const [facts, setFacts] = useState<FactRow[]>([]);
    const [bulkFacts, setBulkFacts] = useState("");
    const [bulkError, setBulkError] = useState("");
    const [overview, setOverview] =
        useState<JSONContent>(EMPTY_OVERVIEW);

    const [loading, setLoading] = useState(true);
    const [ready, setReady] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const baseEndpoint =
        `/api/admin/packages/${encodeURIComponent(packageId)}`;

    const endpoint = `${baseEndpoint}/content`;

    const wordCount = description.trim()
        ? description.trim().split(/\s+/).length
        : 0;

    useEffect(() => {
        if (!canEdit) return;

        const controller = new AbortController();

        async function loadContent() {
            try {
                const [packageResponse, contentResponse] =
                    await Promise.all([
                        fetch(baseEndpoint, {
                            cache: "no-store",
                            signal: controller.signal,
                        }),
                        fetch(endpoint, {
                            cache: "no-store",
                            signal: controller.signal,
                        }),
                    ]);

                if (controller.signal.aborted) return;

                if (
                    packageResponse.status === 401 ||
                    contentResponse.status === 401
                ) {
                    window.location.replace("/admin/login");
                    return;
                }

                if (
                    !packageResponse.ok ||
                    !contentResponse.ok
                ) {
                    throw new Error("Unable to load package content.");
                }

                const packageData = await packageResponse.json();

                const data: PackageContent =
                    await contentResponse.json();

                if (controller.signal.aborted) return;

                if (packageData.status !== "draft") {
                    setReady(false);
                    setError("Only draft packages can be edited.");
                    return;
                }

                setPackageTitle(packageData.title);
                setDescription(data.short_description);

                setFacts(
                    data.trip_facts.map((fact) => ({
                        ...fact,
                        rowId: crypto.randomUUID(),
                    }))
                );

                setOverview(data.overview);
                setReady(true);
                setError("");
            } catch {
                if (!controller.signal.aborted) {
                    setReady(false);
                    setError("Unable to load package content.");
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        void loadContent();

        return () => controller.abort();
    }, [baseEndpoint, endpoint, canEdit]);

    function addFact() {
        if (facts.length >= 40) return;
        const rowId = crypto.randomUUID();
        setSuccess("");
        setFacts(previous => [...previous, { rowId, icon: "info", label: "", value: "" }]);
        requestAnimationFrame(() => document.getElementById(`fact-label-${rowId}`)?.focus());
    }

    function importFacts() {
        setBulkError("");
        const lines = bulkFacts.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        if (!lines.length) return;
        if (facts.length + lines.length > 40) {
            setBulkError("A package can contain at most 40 trip facts.");
            return;
        }
        const imported: FactRow[] = [];
        for (const line of lines) {
            const separator = line.includes("|") ? line.indexOf("|") : line.indexOf(":");
            const label = separator >= 0 ? line.slice(0, separator).trim() : "";
            const value = separator >= 0 ? line.slice(separator + 1).trim() : "";
            if (!label || !value || label.length > 80 || value.length > 300) {
                setBulkError("Use Label | Value (or Label: Value) on each line. Labels: 80 characters; values: 300.");
                return;
            }
            const text = label.toLowerCase();
            const icon = /duration|hour|time/.test(text) ? "clock"
                : /altitude|elevation|height/.test(text) ? "mountain"
                : /group|travell?er/.test(text) ? "users"
                : /difficulty|grade/.test(text) ? "gauge"
                : /meal|food/.test(text) ? "utensils"
                : /accommodation|lodg/.test(text) ? "bed"
                : /season|weather/.test(text) ? "sun"
                : /transport|trail|route/.test(text) ? "route"
                : /destination|region|location|point/.test(text) ? "map-pin" : "info";
            imported.push({ rowId: crypto.randomUUID(), label, value, icon });
        }
        setFacts(previous => [...previous, ...imported]);
        setBulkFacts("");
        setSuccess("");
    }

    function updateFact(
        rowId: string,
        field: keyof TripFact,
        value: string
    ) {
        setSuccess("");

        setFacts((previous) =>
            previous.map((fact) =>
                fact.rowId === rowId
                    ? { ...fact, [field]: value }
                    : fact
            )
        );
    }

    function moveFact(index: number, direction: number) {
        setSuccess("");

        setFacts((previous) => {
            const target = index + direction;

            if (target < 0 || target >= previous.length) {
                return previous;
            }

            const next = [...previous];

            [next[index], next[target]] = [
                next[target],
                next[index],
            ];

            return next;
        });
    }

    function removeFact(rowId: string) {
        setSuccess("");

        setFacts((previous) =>
            previous.filter((fact) => fact.rowId !== rowId)
        );
    }

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        if (!ready || !canEdit || saving) return;

        setError("");
        setSuccess("");

        if (wordCount > 80) {
            setError("Short description cannot exceed 80 words.");
            return;
        }

        if (
            facts.some(
                (fact) =>
                    !fact.label.trim() || !fact.value.trim()
            )
        ) {
            setError("Complete or remove all empty trip facts.");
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
                    short_description: description.trim(),
                    trip_facts: facts.map((fact) => ({
                        icon: fact.icon,
                        label: fact.label.trim(),
                        value: fact.value.trim(),
                    })),
                    overview,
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
                        : "Unable to save content."
                );
                return;
            }

            setSuccess("Package content saved successfully.");
            goToNextSection();
        } catch {
            setError(
                "Unable to confirm the save. Verify your content before retrying."
            );
        } finally {
            setSaving(false);
        }
    }

    if (!canEdit) {
        return (
            <main className="p-8">
                <p role="alert" className="text-red-700">
                    You do not have permission to edit package content.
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
                Loading package content...
            </main>
        );
    }

    if (!ready) {
        return (
            <main className="p-8">
                <p role="alert" className="text-red-700">
                    {error || "Unable to load package."}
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
        <main className="package-editor mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-7 lg:px-9 lg:py-8">
            <Link
                href="/admin/packages"
                className="mb-6 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-sky-800"
            >
                <ArrowLeft size={16} />
                Packages
            </Link>

            <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">
                    {packageTitle}
                </h1>

                <Link
                    href={`/admin/packages/${packageId}/preview`}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-sky-800 hover:bg-sky-50"
                >
                    Preview saved content
                </Link>
            </header>

            <PackageEditorTabs
                packageId={packageId}
                active="overview"
            />
            <form onSubmit={handleSubmit} className="space-y-6">
                <fieldset
                    disabled={saving}
                    className="space-y-6"
                >
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                        <label
                            htmlFor="description"
                            className="font-semibold text-slate-900"
                        >
                            Short description
                        </label>

                        <textarea
                            id="description"
                            rows={4}
                            maxLength={2000}
                            value={description}
                            onChange={(event) => {
                                setDescription(event.target.value);
                                setSuccess("");
                            }}
                            placeholder="A brief introduction to this package..."
                            className={`${INPUT_CLASS} mt-4 resize-y`}
                        />

                        <p
                            className={`mt-2 text-right text-xs ${wordCount > 80
                                ? "text-red-700"
                                : "text-slate-500"
                                }`}
                        >
                            {wordCount} / 80 words
                        </p>
                    </section>

                    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                        <header className="mb-5 flex items-center justify-between gap-4">
                            <h2 className="font-semibold text-slate-900">
                                Trip facts
                            </h2>

                        </header>

                        {facts.length === 0 && (
                            <p className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                                No trip facts yet.
                            </p>
                        )}

                        <div className="space-y-3">
                            {facts.map((fact, index) => {
                                const Icon =
                                    FACT_ICONS[
                                    fact.icon as keyof typeof FACT_ICONS
                                    ] || Info;

                                return (
                                    <div
                                        key={fact.rowId}
                                        className="rounded-lg border border-slate-200 p-4"
                                    >
                                        <div className="mb-3 flex items-center gap-2">
                                            <div className="rounded-full bg-sky-100 p-2 text-sky-800">
                                                <Icon size={18} />
                                            </div>

                                            <select
                                                aria-label={`Icon for card ${index + 1}`}
                                                value={fact.icon}
                                                onChange={(event) =>
                                                    updateFact(
                                                        fact.rowId,
                                                        "icon",
                                                        event.target.value
                                                    )
                                                }
                                                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                                            >
                                                {Object.keys(FACT_ICONS).map(
                                                    (icon) => (
                                                        <option key={icon} value={icon}>
                                                            {icon.replaceAll("-", " ")}
                                                        </option>
                                                    )
                                                )}
                                            </select>

                                            <div className="ml-auto flex gap-1">
                                                <button
                                                    type="button"
                                                    aria-label="Move card up"
                                                    title="Move up"
                                                    disabled={index === 0}
                                                    onClick={() =>
                                                        moveFact(index, -1)
                                                    }
                                                    className="rounded p-2 hover:bg-slate-100 disabled:opacity-30"
                                                >
                                                    <ArrowUp size={16} />
                                                </button>

                                                <button
                                                    type="button"
                                                    aria-label="Move card down"
                                                    title="Move down"
                                                    disabled={index === facts.length - 1}
                                                    onClick={() =>
                                                        moveFact(index, 1)
                                                    }
                                                    className="rounded p-2 hover:bg-slate-100 disabled:opacity-30"
                                                >
                                                    <ArrowDown size={16} />
                                                </button>

                                                <button
                                                    type="button"
                                                    title="Remove card"
                                                    aria-label="Remove card"
                                                    onClick={() =>
                                                        removeFact(fact.rowId)
                                                    }
                                                    className="rounded p-2 text-red-700 hover:bg-red-50"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </div>

                                        <div className="grid gap-3 md:grid-cols-2">
                                            <label className="space-y-1 text-sm text-slate-600">
                                                <span>Label</span>

                                                <input
                                                    id={`fact-label-${fact.rowId}`}
                                                    required
                                                    maxLength={80}
                                                    value={fact.label}
                                                    placeholder="e.g. Destination"
                                                    onChange={(event) =>
                                                        updateFact(
                                                            fact.rowId,
                                                            "label",
                                                            event.target.value
                                                        )
                                                    }
                                                    className={INPUT_CLASS}
                                                />
                                            </label>

                                            <label className="space-y-1 text-sm text-slate-600">
                                                <span>Value</span>

                                                <input
                                                    required
                                                    maxLength={300}
                                                    value={fact.value}
                                                    placeholder="e.g. Nepal"
                                                    onChange={(event) =>
                                                        updateFact(
                                                            fact.rowId,
                                                            "value",
                                                            event.target.value
                                                        )
                                                    }
                                                    className={INPUT_CLASS}
                                                />
                                            </label>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="mt-4 flex justify-start">
                            <button
                                type="button"
                                onClick={addFact}
                                disabled={facts.length >= 40}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-sky-800 hover:bg-sky-50 disabled:opacity-50"
                            >
                                <Plus size={16} />
                                Add card
                            </button>
                        </div>
                        <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
                            <summary className="cursor-pointer text-sm font-medium text-sky-800">Paste multiple trip facts</summary>
                            <p className="my-2 text-xs text-slate-600">One fact per line, using Label | Value. Icons are suggested automatically; you can adjust them after importing.</p>
                            <textarea rows={5} value={bulkFacts} maxLength={16000} onChange={event => { setBulkFacts(event.target.value); setBulkError(""); }} className={INPUT_CLASS} placeholder={"Destination | Nepal\nDuration | 5 days\nMaximum altitude | 4,100 m"} aria-label="Bulk trip facts" />
                            {bulkError && <p role="alert" className="mt-2 text-sm text-red-700">{bulkError}</p>}
                            <button type="button" onClick={importFacts} disabled={!bulkFacts.trim() || facts.length >= 40} className="mt-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">Import facts</button>
                        </details>

                        {facts.length > 0 && (
                            <div className="mt-6">
                                <p className="mb-3 text-sm font-medium text-slate-700">
                                    Preview
                                </p>

                                <div className="grid gap-3 rounded-lg bg-sky-50 p-4 sm:grid-cols-2">
                                    {facts.map((fact) => {
                                        const Icon =
                                            FACT_ICONS[
                                            fact.icon as keyof typeof FACT_ICONS
                                            ] || Info;

                                        return (
                                            <div
                                                key={fact.rowId}
                                                className="flex items-center gap-3 rounded-md border border-sky-100 bg-white p-3"
                                            >
                                                <span className="rounded-full bg-sky-100 p-2 text-sky-800">
                                                    <Icon size={18} />
                                                </span>

                                                <div className="min-w-0">
                                                    <p className="break-words text-xs uppercase tracking-wide text-slate-500">
                                                        {fact.label || "Card label"}
                                                    </p>

                                                    <p className="break-words text-sm font-semibold text-slate-900">
                                                        {fact.value || "Card value"}
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </section>

                    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                        <h2 className="mb-4 font-semibold text-slate-900">
                            Detailed overview
                        </h2>

                        <RichTextEditor
                            initialContent={overview}
                            disabled={saving}
                            onChange={(content) => {
                                setOverview(content);
                                setSuccess("");
                            }}
                        />
                    </section>
                </fieldset>

                {error && (
                    <p
                        role="alert"
                        className="rounded-md bg-red-50 p-4 text-sm text-red-700"
                    >
                        {error}
                    </p>
                )}

                {success && (
                    <p
                        role="status"
                        className="rounded-md bg-green-50 p-4 text-sm text-green-700"
                    >
                        {success}
                    </p>
                )}

                <div className="flex justify-end">
                    <button
                        type="submit"
                        disabled={saving || wordCount > 80}
                        className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                        {saving ? "Saving..." : "Save & continue"}
                    </button>
                </div>
            </form>
        </main>
    );
}