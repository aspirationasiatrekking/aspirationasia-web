import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Clock } from "lucide-react";

import Container from "@/components/ui/Container";
import PackageBookingLayout from "@/components/packages/PackageBookingLayout";
import { getPublicDetails } from "@/lib/api/public-details";
import PackageMap from "@/components/packages/PackageMap";
import { getPublicMap } from "@/lib/api/public-map";
import PackageInclusions from "@/components/packages/PackageInclusions";
import { getPublicInclusions } from "@/lib/api/public-inclusions";
import PackageItinerary from "@/components/packages/PackageItinerary";
import { getPublicItinerary } from "@/lib/api/public-itinerary";
import PackageOverview from "@/components/packages/PackageOverview";
import PackageGallery from "@/components/packages/PackageGallery";

import { getPackageDetail } from "@/lib/api/packages";
import { getPublicGallery } from "@/lib/api/public-gallery";

type PackagePageProps = {
  params: Promise<{
    slug: string;
  }>;
};

async function PackageContent({
  params,
}: PackagePageProps) {
  const { slug } = await params;

  const [packageData, gallery, itinerary, inclusions, map, details] = await Promise.all([
    getPackageDetail(slug),
    getPublicGallery(slug).catch(() => null),
    getPublicItinerary(slug).catch(() => null),
    getPublicInclusions(slug).catch(() => null),
    getPublicMap(slug).catch(() => null),
    getPublicDetails(slug).catch(() => null),
  ]);

  if (!packageData) {
    notFound();
  }

  const galleryImages = (gallery?.items ?? []).map(
    (image) => ({
      ...image,
      src: `/api/packages/${encodeURIComponent(slug)}/gallery/${image.id}/file`,
    })
  );

  return (
    <Container className="py-8 lg:py-12">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-primary lg:text-4xl">
          {packageData.title}
        </h1>

        <div className="mt-4 flex items-center gap-2 text-sm text-slate-600">
          <Clock size={17} />

          {packageData.duration_value}{" "}
          {packageData.duration_unit}
        </div>
      </header>

      <PackageGallery
        images={galleryImages}
        packageTitle={packageData.title}
      />

      <PackageBookingLayout slug={slug} details={details} title={packageData.title} durationDays={packageData.duration_value}>
        <PackageOverview
          content={packageData.content}
        />
        <PackageItinerary days={itinerary?.items ?? []} imageBase={`/api/packages/${encodeURIComponent(slug)}/itinerary`} />
        <PackageInclusions content={inclusions} />
        <PackageMap image={map} imageBase={`/api/packages/${encodeURIComponent(slug)}/map`} />
      </PackageBookingLayout>
    </Container>
  );
}

export default function PackagePage({
  params,
}: PackagePageProps) {
  return (
    <Suspense
      fallback={
        <Container className="py-8">
          <div className="h-10 w-3/4 animate-pulse rounded bg-gray-200" />

          <div className="mt-4 h-5 w-40 animate-pulse rounded bg-gray-200" />
        </Container>
      }
    >
      <PackageContent params={params} />
    </Suspense>
  );
}