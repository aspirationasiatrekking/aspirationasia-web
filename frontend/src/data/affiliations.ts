import type { Affiliation } from "@/types/affiliation";

// Temporary design data.
// Verify company affiliations before production.

export const affiliations: readonly Affiliation[] = [
  {
    id: 1,
    name: "Nepal Tourism Board",
    abbreviation: "NTB",
    image: "/images/affiliations/ntb.jpg",
  },
  {
    id: 2,
    name: "Trekking Agencies' Association of Nepal",
    abbreviation: "TAAN",
    image: "/images/affiliations/taan.png",
  },
  {
    id: 3,
    name: "Nepal Mountaineering Association",
    abbreviation: "NMA",
    image: "/images/affiliations/nma.png",
  },
];