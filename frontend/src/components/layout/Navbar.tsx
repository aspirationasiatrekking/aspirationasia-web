import Container from "@/components/ui/Container";
import DesktopNavigation from "@/components/layout/DesktopNavigation";
import MobileMenu from "@/components/layout/MobileMenu";

import { navigation } from "@/config/navigation";

export default function Navbar() {
  return (
    <nav
      aria-label="Main navigation"
      className="relative z-40 bg-primary text-white"
    >
      <Container>
        <DesktopNavigation items={navigation} />

        <div className="xl:hidden">
          <MobileMenu />
        </div>
      </Container>
    </nav>
  );
}