import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Clock } from "lucide-react";

import Container from "@/components/ui/Container";
import PackageOverview from "@/components/packages/PackageOverview";
import { getPackageDetail } from "@/lib/api/packages";

type PackagePageProps = {
  params: Promise<{
    slug: string;
  }>;
};

async function PackageContent({
  params,
}: PackagePageProps) {
  const { slug } = await params;

  const packageData = await getPackageDetail(slug);

  if (!packageData) {
    notFound();
  }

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

      <div className="max-w-4xl">
        <PackageOverview content={packageData.content} />
      </div>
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