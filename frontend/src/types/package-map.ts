export type PackageMapPublic = {
  id: string;
  alt_text: string;
  width: number;
  height: number;
};

export type PackageMapAdmin = PackageMapPublic & {
  package_id: string;
  size_bytes: number;
  created_at: string;
  updated_at: string;
};
