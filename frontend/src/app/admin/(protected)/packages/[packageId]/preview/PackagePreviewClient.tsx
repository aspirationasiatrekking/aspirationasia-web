"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Clock, Eye } from "lucide-react";

import { useAdmin } from "@/components/admin/AdminContext";
import PackageOverview from "@/components/packages/PackageOverview";

import type { AdminPackageList } from "@/types/admin-package";
import type { PackageContent } from "@/types/package-content";

type AdminPackage = AdminPackageList["items"][number];

interface PreviewData {
  package: AdminPackage;
  content: PackageContent;
}

export default function PackagePreviewClient({
  packageId,
}: {
  packageId: string;
}) {
  const staff = useAdmin();

  const canRead = staff.permissions.includes("packages.read");

  const [data, setData] = useState<PreviewData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!canRead) return;

    const controller = new AbortController();

    const base =
      `/api/admin/packages/${encodeURIComponent(packageId)}`;

    async function loadPreview() {
      try {
        const [packageResponse, contentResponse] =
          await Promise.all([
            fetch(base, {
              cache: "no-store",
              signal: controller.signal,
            }),
            fetch(`${base}/content`, {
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
          throw new Error("Unable to load preview.");
        }

        const pkg: AdminPackage =
          await packageResponse.json();

        const content: PackageContent =
          await contentResponse.json();

        if (!controller.signal.aborted) {
          setData({
            package: pkg,
            content,
          });

          setError("");
        }
      } catch {
        if (!controller.signal.aborted) {
          setData(null);
          setError("Unable to load package preview.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadPreview();

    return () => controller.abort();
  }, [packageId, canRead]);

  if (!canRead) {
    return (
      <p role="alert" className="p-8 text-red-700">
        Package read permission required.
      </p>
    );
  }

  if (loading) {
    return (
      <p className="p-8 text-sm text-slate-500">
        Loading preview...
      </p>
    );
  }

  if (!data) {
    return (
      <p role="alert" className="p-8 text-red-700">
        {error || "Package not found."}
      </p>
    );
  }

  const canReturnToEditor =
    data.package.status === "draft" &&
    staff.permissions.includes("packages.update");

  return (
    <main className="min-h-screen bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-6 py-3">
        <div className="flex items-center gap-2 text-sm text-amber-800">
          <Eye size={17} />

          Preview of saved {data.package.status} content
        </div>

        <Link
          href={
            canReturnToEditor
              ? `/admin/packages/${packageId}/content`
              : "/admin/packages"
          }
          className="inline-flex items-center gap-2 text-sm font-medium text-sky-800"
        >
          <ArrowLeft size={16} />

          {canReturnToEditor
            ? "Return to editor"
            : "Return to packages"}
        </Link>
      </div>

      <article className="mx-auto max-w-5xl px-6 py-10">
        <header className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 lg:text-4xl">
            {data.package.title}
          </h1>

          <p className="mt-4 flex items-center gap-2 text-sm text-slate-600">
            <Clock size={17} />

            {data.package.duration_value} days
          </p>
        </header>

        <PackageOverview content={data.content} />
      </article>
    </main>
  );
}