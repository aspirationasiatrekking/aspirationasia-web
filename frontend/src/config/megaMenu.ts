import type { MegaMenuConfig } from "@/types/megaMenu";

const everestTreks = [
  {
    label: "Everest Base Camp Trek",
    href: "/trips/everest-base-camp",
  },
  {
    label: "Everest Three Passes Trek",
    href: "/trips/everest-three-passes",
  },
  {
    label: "Gokyo Lakes Trek",
    href: "/trips/gokyo-lakes",
  },
  {
    label: "Everest View Trek",
    href: "/trips/everest-view",
  },
  {
    label: "Everest Base Camp Short Trek",
    href: "/trips/everest-base-camp-short",
  },
  {
    label: "Everest Base Camp via Gokyo",
    href: "/trips/everest-base-camp-gokyo",
  },
];

const annapurnaTreks = [
  {
    label: "Annapurna Base Camp Trek",
    href: "/trips/annapurna-base-camp",
  },
  {
    label: "Annapurna Circuit Trek",
    href: "/trips/annapurna-circuit",
  },
  {
    label: "Mardi Himal Trek",
    href: "/trips/mardi-himal",
  },
  {
    label: "Ghorepani Poon Hill Trek",
    href: "/trips/ghorepani-poon-hill",
  },
];

const manasluTreks = [
  {
    label: "Manaslu Circuit Trek",
    href: "/trips/manaslu-circuit",
  },
  {
    label: "Tsum Valley Trek",
    href: "/trips/tsum-valley",
  },
];

const langtangTreks = [
  {
    label: "Langtang Valley Trek",
    href: "/trips/langtang-valley",
  },
  {
    label: "Gosaikunda Trek",
    href: "/trips/gosaikunda",
  },
  {
    label: "Tamang Heritage Trek",
    href: "/trips/tamang-heritage",
  },
];

const mustangTreks = [
  {
    label: "Upper Mustang Trek",
    href: "/trips/upper-mustang",
  },
  {
    label: "Lower Mustang Trek",
    href: "/trips/lower-mustang",
  },
];

export const megaMenus: Record<
  string,
  MegaMenuConfig | undefined
> = {
  "/nepal-trekking": {
    categories: [
      {
        id: "all",
        label: "All Treks",
        links: [
          ...everestTreks,
          ...annapurnaTreks,
          ...manasluTreks,
          ...langtangTreks,
          ...mustangTreks,
        ],
      },
      {
        id: "everest",
        label: "Everest Region",
        links: everestTreks,
      },
      {
        id: "annapurna",
        label: "Annapurna Region",
        links: annapurnaTreks,
      },
      {
        id: "manaslu",
        label: "Manaslu Region",
        links: manasluTreks,
      },
      {
        id: "langtang",
        label: "Langtang Region",
        links: langtangTreks,
      },
      {
        id: "mustang",
        label: "Mustang Region",
        links: mustangTreks,
      },
    ],
  },

  "/nepal-tours": {
    categories: [
      {
        id: "cultural",
        label: "Cultural Tours",
        links: [
          {
            label: "Kathmandu Valley Tour",
            href: "/trips/kathmandu-valley-tour",
          },
          {
            label: "Nepal Heritage Tour",
            href: "/trips/nepal-heritage-tour",
          },
        ],
      },
      {
        id: "adventure",
        label: "Adventure Tours",
        links: [
          {
            label: "Pokhara Adventure Tour",
            href: "/trips/pokhara-adventure-tour",
          },
          {
            label: "Nepal Adventure Tour",
            href: "/trips/nepal-adventure-tour",
          },
        ],
      },
      {
        id: "wildlife",
        label: "Wildlife Tours",
        links: [
          {
            label: "Chitwan Jungle Safari",
            href: "/trips/chitwan-jungle-safari",
          },
          {
            label: "Bardia Jungle Safari",
            href: "/trips/bardia-jungle-safari",
          },
        ],
      },
    ],
  },
};