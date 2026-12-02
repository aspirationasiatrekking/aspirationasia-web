import type { NavItem } from "@/types/navigation";

export const navigation = [
  {
    label: "Nepal Trekking",
    href: "/nepal-trekking",
    children: [
      {
        label: "Everest Region",
        href: "/nepal-trekking/everest",
      },
      {
        label: "Annapurna Region",
        href: "/nepal-trekking/annapurna",
      },
      {
        label: "Langtang Region",
        href: "/nepal-trekking/langtang",
      },
      {
        label: "Manaslu Region",
        href: "/nepal-trekking/manaslu",
      },
    ],
  },
  {
    label: "Nepal Tours",
    href: "/nepal-tours",
    children: [
      {
        label: "Cultural Tours",
        href: "/nepal-tours/cultural",
      },
      {
        label: "Adventure Tours",
        href: "/nepal-tours/adventure",
      },
      {
        label: "Wildlife Tours",
        href: "/nepal-tours/wildlife",
      },
    ],
  },
  {
    label: "Mt. Kailash",
    href: "/mt-kailash",
  },
  {
    label: "Bhutan",
    href: "/bhutan",
  },
  {
    label: "Tibet",
    href: "/tibet",
  },
  {
    label: "About Us",
    href: "/about-us",
  },
  {
    label: "Blog",
    href: "/blog",
  },
  {
    label: "Reviews",
    href: "/reviews",
  },
  {
    label: "Contact Us",
    href: "/contact-us",
  },
] as const satisfies readonly NavItem[];