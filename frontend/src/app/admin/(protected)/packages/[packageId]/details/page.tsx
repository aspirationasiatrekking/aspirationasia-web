import { Suspense } from "react";

import PackageDetailsClient from "./PackageDetailsClient";

export const instant = false;

type Props = {
  params: Promise<{
    packageId: string;
  }>;
};

async function SectionPage({ params }: Props) {
  const { packageId } = await params;

  return (
    <PackageDetailsClient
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
          Loading package...
        </p>
      }
    >
      <SectionPage params={params} />
    </Suspense>
  );
}