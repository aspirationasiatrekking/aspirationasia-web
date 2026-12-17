export type PackageStatus =
  | "published"
  | "draft"
  | "archived";

export interface AdminPackage {
  id: string;
  title: string;
  slug: string;
  duration_value: number;
  duration_unit: string;
  status: PackageStatus;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export interface AdminPackageList {
  items: AdminPackage[];
  total: number;
  limit: number;
  offset: number;
}   