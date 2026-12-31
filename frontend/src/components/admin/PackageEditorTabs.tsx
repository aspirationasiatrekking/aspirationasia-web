"use client";

import { useAdmin } from "@/components/admin/AdminContext";
import Link from "next/link";
import { BadgeDollarSign, ClipboardList, FileText, Images, ListChecks, Map, Milestone, Send } from "lucide-react";

export type PackageTab = "basic" | "overview" | "gallery" | "itinerary" | "inclusions" | "map" | "details" | "status";

type Props = {
    packageId: string;
    active: PackageTab;
    canEdit?: boolean;
};

const sections = [
    { key: "basic", label: "Basic information", path: "edit", icon: ClipboardList, editOnly: true },
    { key: "overview", label: "Overview & facts", path: "content", icon: FileText, editOnly: true },
    { key: "gallery", label: "Gallery", path: "gallery", icon: Images, editOnly: false },
    { key: "itinerary", label: "Itinerary", path: "itinerary", icon: Milestone, editOnly: false },
    { key: "inclusions", label: "Inclusions & exclusions", path: "inclusions", icon: ListChecks, editOnly: false },
    { key: "map", label: "Trip map", path: "map", icon: Map, editOnly: false },
    { key: "details", label: "Pricing & dates", path: "details", icon: BadgeDollarSign, editOnly: false },
    { key: "status", label: "Publishing", path: "status", icon: Send, editOnly: false },
] as const;

export function getNextSection(packageId: string, active: PackageTab) {
    const next = sections[sections.findIndex(section => section.key === active) + 1];
    return next && { label: next.label, href: `/admin/packages/${encodeURIComponent(packageId)}/${next.path}` };
}

export default function PackageEditorTabs({ packageId, active, canEdit = true }: Props) {
    const staff = useAdmin();
    const base = `/admin/packages/${encodeURIComponent(packageId)}`;
    const visible = sections.filter(section => canEdit || !section.editOnly);

    return (
        <nav aria-label="Package sections" className="mb-6 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-4">
                {visible.map(({ key, label, path, icon: Icon }) => (
                    <Link
                        key={key}
                        href={`${base}/${path}`}
                        aria-current={active === key ? "page" : undefined}
                        className={`flex min-h-12 min-w-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium leading-snug transition-colors sm:text-sm ${active === key
                            ? "border-blue-200 bg-blue-50 text-blue-800 ring-1 ring-blue-100"
                            : "border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50 hover:text-blue-800"
                        }`}
                    >
                        <Icon size={17} className="shrink-0" />
                        <span>{label}</span>
                    </Link>
                ))}
            </div>
            {staff.permissions.includes("navigation.read") && staff.permissions.includes("packages.read") && (
                <Link href={`/admin/navigation?package=${encodeURIComponent(packageId)}`} className="mt-2 inline-block rounded-lg px-3 py-2 text-sm font-medium text-blue-800 hover:bg-blue-50">Manage navigation assignments</Link>
            )}
        </nav>
    );
}
