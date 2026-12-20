import { Suspense } from "react";

import PackageItineraryClient from "./PackageItineraryClient";

export const instant = false;

type Props = {
  params: Promise<{
    packageId: string;
  }>;
};

async function ItineraryPage({ params }: Props) {
  const { packageId } = await params;

  return (
    <PackageItineraryClient
      key={packageId}
      packageId={packageId}
    />
  );
}

export default function Page({ params }: Props) {
  return (
    <Suspense
      fallback={
        <p className="p-8 text-sm text-slate-500">
          Loading package itinerary...
        </p>
      }
    >
      <ItineraryPage params={params} />
    </Suspense>
  );
}