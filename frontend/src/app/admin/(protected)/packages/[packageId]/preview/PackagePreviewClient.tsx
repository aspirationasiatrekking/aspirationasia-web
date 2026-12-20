"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Clock, Eye, Images } from "lucide-react";

import { useAdmin } from "@/components/admin/AdminContext";

import PackageMap from "@/components/packages/PackageMap";
import PackageInclusions from "@/components/packages/PackageInclusions";
import PackageItinerary from "@/components/packages/PackageItinerary";
import PackageOverview from "@/components/packages/PackageOverview";
import PackageGallery from "@/components/packages/PackageGallery";
import PackageBookingLayout from "@/components/packages/PackageBookingLayout";

import type { AdminPackageList } from "@/types/admin-package";
import type { PackageContent } from "@/types/package-content";
import type { PackageGallery as PackageGalleryData } from "@/types/package-gallery";
import type { Itinerary } from "@/types/package-itinerary";
import type { PackageInclusionsAdmin } from "@/types/package-inclusions";
import type { PackageMapAdmin } from "@/types/package-map";
import type { PackageDetailsAdmin } from "@/types/package-details";

type AdminPackage = AdminPackageList["items"][number];

interface PreviewData {
  package: AdminPackage;
  content: PackageContent;
  gallery: PackageGalleryData;
  itinerary: Itinerary;
  inclusions: PackageInclusionsAdmin;
  map: PackageMapAdmin | null;
  details: PackageDetailsAdmin;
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

    const base = `/api/admin/packages/${encodeURIComponent(packageId)}`;

    async function fetchSection<T>(path: string): Promise<T> {
      const response = await fetch(`${base}${path}`, {
        cache: "no-store",
        signal: controller.signal,
      });

      if (response.status === 401) {
        if (!controller.signal.aborted) {
          window.location.replace("/admin/login");
        }

        throw new Error("Authentication required.");
      }

      if (!response.ok) {
        throw new Error(`Unable to load ${path || "package"}.`);
      }

      return (await response.json()) as T;
    }

    async function loadPreview() {
      try {
        const [
          pkg,
          content,
          gallery,
          itinerary,
          inclusions,
          map,
          details,
        ] = await Promise.all([
          fetchSection<AdminPackage>(""),
          fetchSection<PackageContent>("/content"),
          fetchSection<PackageGalleryData>("/gallery"),
          fetchSection<Itinerary>("/itinerary"),
          fetchSection<PackageInclusionsAdmin>("/inclusions"),
          fetchSection<PackageMapAdmin | null>("/map"),
          fetchSection<PackageDetailsAdmin>("/details"),
        ]);

        if (controller.signal.aborted) return;

        setData({
          package: pkg,
          content,
          gallery,
          itinerary,
          inclusions,
          map,
          details,
        });

        setError("");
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

  const editorBase = `/admin/packages/${packageId}`;
  const apiBase = `/api/admin/packages/${encodeURIComponent(packageId)}`;

  const galleryImages = data.gallery.items.map((image) => ({
    ...image,
    src: `${apiBase}/gallery/${image.id}/file`,
  }));

  const linkClass = "text-sm font-medium text-sky-800";

  return (
    <main className="min-h-screen bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-6 py-3">
        <div className="flex items-center gap-2 text-sm text-amber-800">
          <Eye size={17} />

          Preview of saved {data.package.status} content
        </div>

        <div className="flex flex-wrap items-center gap-5">
          <Link href={`${editorBase}/status`} className={linkClass}>
            Publishing
          </Link>

          <Link href={`${editorBase}/details`} className={linkClass}>
            Pricing &amp; dates
          </Link>

          <Link href={`${editorBase}/map`} className={linkClass}>
            {canReturnToEditor ? "Edit map" : "View map"}
          </Link>

          <Link href={`${editorBase}/inclusions`} className={linkClass}>
            {canReturnToEditor ? "Edit inclusions" : "View inclusions"}
          </Link>

          <Link href={`${editorBase}/itinerary`} className={linkClass}>
            {canReturnToEditor ? "Edit itinerary" : "View itinerary"}
          </Link>

          <Link
            href={`${editorBase}/gallery`}
            className={`inline-flex items-center gap-2 ${linkClass}`}
          >
            <Images size={16} />

            {canReturnToEditor ? "Edit gallery" : "View gallery"}
          </Link>

          <Link
            href={
              canReturnToEditor
                ? `${editorBase}/content`
                : "/admin/packages"
            }
            className={`inline-flex items-center gap-2 ${linkClass}`}
          >
            <ArrowLeft size={16} />

            {canReturnToEditor
              ? "Return to editor"
              : "Return to packages"}
          </Link>
        </div>
      </div>

      <article className="mx-auto max-w-6xl px-6 py-10">
        <header className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 lg:text-4xl">
            {data.package.title}
          </h1>

          <p className="mt-4 flex items-center gap-2 text-sm text-slate-600">
            <Clock size={17} />

            {data.package.duration_value} days
          </p>
        </header>

        <PackageGallery
          images={galleryImages}
          packageTitle={data.package.title}
        />

        <PackageBookingLayout details={data.details} title={data.package.title} durationDays={data.package.duration_value} preview>
          <PackageOverview content={data.content} />

          <PackageItinerary
            days={data.itinerary.items}
            imageBase={`${apiBase}/itinerary`}
          />

          <PackageInclusions content={data.inclusions} />


          <PackageMap
            image={data.map}
            imageBase={`${apiBase}/map`}
          />
        </PackageBookingLayout>
      </article>
    </main>
  );
}