import { Suspense } from "react";

import PackagePreviewClient from "./PackagePreviewClient";

export const instant = false;

type Props = {
  params: Promise<{ packageId: string }>;
};

async function PreviewContent({ params }: Props) {
  const { packageId } = await params;

  return (
    <PackagePreviewClient
      key={packageId}
      packageId={packageId}
    />
  );
}

export default function PackagePreviewPage({
  params,
}: Props) {
  return (
    <Suspense
      fallback={
        <p className="p-8 text-sm text-slate-500">
          Loading preview...
        </p>
      }
    >
      <PreviewContent params={params} />
    </Suspense>
  );
}