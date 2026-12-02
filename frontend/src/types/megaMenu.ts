import type { NavLink } from "@/types/navigation";

export type MegaMenuCategory = {
  id: string;
  label: string;
  links: readonly NavLink[];
};

export type MegaMenuConfig = {
  categories: readonly MegaMenuCategory[];
};