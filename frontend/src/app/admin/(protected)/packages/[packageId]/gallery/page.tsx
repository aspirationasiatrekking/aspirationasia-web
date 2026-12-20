import { Suspense } from "react";

import PackageGalleryClient from "./PackageGalleryClient";

export const instant = false;

type Props = {
  params: Promise<{
    packageId: string;
  }>;
};

async function GalleryPage({ params }: Props) {
  const { packageId } = await params;

  return (
    <PackageGalleryClient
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
          Loading package gallery...
        </p>
      }
    >
      <GalleryPage params={params} />
    </Suspense>
  );
}