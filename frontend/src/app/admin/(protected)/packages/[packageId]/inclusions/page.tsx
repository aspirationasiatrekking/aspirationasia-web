import { Suspense } from "react";

import PackageInclusionsClient from "./PackageInclusionsClient";

export const instant = false;

type Props = {
  params: Promise<{
    packageId: string;
  }>;
};

async function InclusionsPage({ params }: Props) {
  const { packageId } = await params;

  return (
    <PackageInclusionsClient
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
          Loading package inclusions...
        </p>
      }
    >
      <InclusionsPage params={params} />
    </Suspense>
  );
}