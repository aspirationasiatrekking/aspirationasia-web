export type Subgroup = { id: string; label: string; package_ids: string[] };
export type NavigationGroup = {
  id: string; label: string; enabled: boolean; package_ids: string[]; subgroups: Subgroup[];
};
export type NavigationConfig = { groups: NavigationGroup[]; featured_ids: string[]; version: number };
export type PackageCardData = {
  id: string; title: string; slug: string; duration_value: number;
  cover_id: string | null; currency: string; price_minor: number | null; regular_minor: number | null;
};
export type PublicNavigation = Omit<NavigationConfig, "version"> & {
  latest_ids: string[]; packages: Record<string, PackageCardData>;
};
