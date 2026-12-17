import { Suspense } from "react";

import EditPackageClient from "./EditPackageClient";

export const instant = false;

type EditPageProps = {
  params: Promise<{
    packageId: string;
  }>;
};

async function EditPackageContent({
  params,
}: EditPageProps) {
  const { packageId } = await params;

  return (
    <EditPackageClient
      key={packageId}
      packageId={packageId}
    />
  );
}

export default function EditPackagePage({
  params,
}: EditPageProps) {
  return (
    <Suspense
      fallback={
        <p className="p-8 text-sm text-slate-500">
          Loading package...
        </p>
      }
    >
      <EditPackageContent params={params} />
    </Suspense>
  );
}