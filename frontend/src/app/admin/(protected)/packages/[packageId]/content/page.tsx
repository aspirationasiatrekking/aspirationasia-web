import { Suspense } from "react";

import PackageContentClient from "./PackageContentClient";

export const instant = false;

type Props = {
  params: Promise<{ packageId: string }>;
};

async function ContentPage({ params }: Props) {
  const { packageId } = await params;

  return (
    <PackageContentClient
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
          Loading package content...
        </p>
      }
    >
      <ContentPage params={params} />
    </Suspense>
  );
}