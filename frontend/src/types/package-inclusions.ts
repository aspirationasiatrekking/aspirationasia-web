export type InclusionGroup = {
  title: string;
  items: string[];
};

export type PackageInclusions = {
  inclusions: InclusionGroup[];
  exclusions: InclusionGroup[];
};

export type PackageInclusionsAdmin = PackageInclusions & {
  package_id: string;
  version: number;
  updated_at: string | null;
};
