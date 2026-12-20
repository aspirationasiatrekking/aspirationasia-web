import { Suspense } from "react";

import PackageMapClient from "./PackageMapClient";

export const instant = false;

type Props = {
  params: Promise<{
    packageId: string;
  }>;
};

async function MapPage({ params }: Props) {
  const { packageId } = await params;

  return (
    <PackageMapClient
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
          Loading trip map...
        </p>
      }
    >
      <MapPage params={params} />
    </Suspense>
  );
}