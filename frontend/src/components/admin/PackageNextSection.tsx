"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { ArrowRight } from "lucide-react";
import { getNextSection, type PackageTab } from "@/components/admin/PackageEditorTabs";

/** Returns a function that opens the next section. Call it after a successful save. */
export function useGoToNextSection(packageId: string, active: PackageTab) {
    const router = useRouter();
    const onScreen = useRef(false);

    // If the user leaves while a save is still running, do not pull them back.
    useEffect(() => {
        onScreen.current = true;
        return () => { onScreen.current = false; };
    }, []);

    return () => {
        const next = getNextSection(packageId, active);
        if (next && onScreen.current) router.push(next.href);
    };
}

/** Manual step forward, for sections that save piece by piece. */
export function ContinueToNextSection({ packageId, active, canLeave }: {
    packageId: string;
    active: PackageTab;
    canLeave?: () => boolean;
}) {
    const next = getNextSection(packageId, active);
    if (!next) return null;

    return (
        <div className="mt-6 flex justify-end">
            <Link
                href={next.href}
                onClick={event => { if (canLeave && !canLeave()) event.preventDefault(); }}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
            >
                Continue to {next.label} <ArrowRight size={16} />
            </Link>
        </div>
    );
}
