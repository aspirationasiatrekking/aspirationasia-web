import { Suspense } from "react";
import ManagedTrips from "@/components/home/ManagedTrips";
import HeroSection from "@/components/home/HeroSection";
import TrustSection from "@/components/home/TrustSection";
import TravelArrangement from "@/components/home/TravelArrangement";
import TravellerMoments from "@/components/home/TravellerMoments";
import TravelInspiration from "@/components/home/TravelInspiration";
import FAQSection from "@/components/home/FAQSection";
import Affiliations from "@/components/home/Affiliations";

export default function HomePage() {
  return (
    <main>
      <HeroSection />
      <Suspense fallback={null}><ManagedTrips section="featured"/></Suspense>
      <TrustSection />
      <Suspense fallback={null}><ManagedTrips section="groups"/></Suspense>
      <Suspense fallback={null}><ManagedTrips section="latest"/></Suspense>
      <TravelArrangement />
      <TravellerMoments />
      <TravelInspiration />
      <FAQSection />
      <Affiliations />
    </main>
  );
}