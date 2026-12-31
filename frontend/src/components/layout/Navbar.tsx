import { Suspense } from "react";
import Container from "@/components/ui/Container";
import ManagedNavigation from "@/components/layout/ManagedNavigation";
import { getPublicNavigation } from "@/lib/api/site-navigation";

async function NavigationData() {
  const data = await getPublicNavigation();
  return <ManagedNavigation data={data}/>;
}

export default function Navbar() {
  return (
    <nav aria-label="Main navigation" className="relative z-40 bg-primary text-white">
      <Container>
        <Suspense fallback={<ManagedNavigation data={null}/>}>
          <NavigationData/>
        </Suspense>
      </Container>
    </nav>
  );
}
