import Link from "next/link";

import Container from "@/components/ui/Container";
import NavDropdown from "@/components/layout/NavDropdown";
import MobileMenu from "@/components/layout/MobileMenu";

import { navigation } from "@/config/navigation";
import type { NavItem } from "@/types/navigation";

const items: readonly NavItem[] = navigation;

export default function Navbar() {
  return (
    <nav
      aria-label="Main navigation"
      className="relative z-40 bg-primary text-white"
    >
      <Container>
        {/* Desktop navigation */}
        <ul className="hidden items-center justify-between gap-3 xl:flex">
          {items.map((item) => (
            <li key={item.href}>
              {item.children ? (
                <NavDropdown item={item} />
              ) : (
                <Link
                  href={item.href}
                  className="block py-4 text-xs font-semibold uppercase transition-colors hover:text-accent"
                >
                  {item.label}
                </Link>
              )}
            </li>
          ))}
        </ul>

        {/* Mobile and tablet navigation */}
        <MobileMenu />
      </Container>
    </nav>
  );
}