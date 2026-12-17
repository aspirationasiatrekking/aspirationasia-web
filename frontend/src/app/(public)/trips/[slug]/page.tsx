import { Suspense } from "react";
import { notFound } from "next/navigation";

import Container from "@/components/ui/Container";
import { getPackage } from "@/lib/api/packages";

type PackagePageProps = {
  params: Promise<{
    slug: string;
  }>;
};

async function PackageContent({
  params,
}: PackagePageProps) {
  const { slug } = await params;

  const packageData = await getPackage(slug);

  if (!packageData) {
    notFound();
  }

  return (
    <Container className="py-8">
      <h1 className="text-3xl font-bold text-primary lg:text-4xl">
        {packageData.title}
      </h1>

      <p className="mt-3 text-sm text-muted">
        Trip duration: {packageData.duration_value}{" "}
        {packageData.duration_unit}
      </p>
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