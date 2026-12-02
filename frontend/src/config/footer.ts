import type { NavLink } from "@/types/navigation";

export const footerLinks = [
  {
    label: "Home",
    href: "/",
  },
  {
    label: "Destinations",
    href: "/destinations",
  },
  {
    label: "Trekking",
    href: "/nepal-trekking",
  },
  {
    label: "Expeditions",
    href: "/expeditions",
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
] as const satisfies readonly NavLink[];