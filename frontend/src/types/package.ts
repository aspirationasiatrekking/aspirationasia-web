import type { PackageContent } from "@/types/package-content";

export type Package = {
  id: string;
  title: string;
  slug: string;
  duration_value: number;
  duration_unit: "days";
  published_at: string;
};

export type PublicPackageContent = Pick<
  PackageContent,
  "short_description" | "trip_facts" | "overview"
>;

export type PackageDetail = Package & {
  content: PublicPackageContent | null;
};