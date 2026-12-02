import HeroSection from "@/components/home/HeroSection";
import FeaturedDeals from "@/components/home/FeaturedDeals";
import TrustSection from "@/components/home/TrustSection";
import TopDestinations from "@/components/home/TopDestinations";
import TopRatedTreks from "@/components/home/TopRatedTreks";
import TravelArrangement from "@/components/home/TravelArrangement";
import TravellerMoments from "@/components/home/TravellerMoments";
import TravelInspiration from "@/components/home/TravelInspiration";
import FAQSection from "@/components/home/FAQSection";
import Affiliations from "@/components/home/Affiliations";

export default function HomePage() {
  return (
    <main>
      <HeroSection />
      <FeaturedDeals />
      <TrustSection />
      <TopDestinations />
      <TopRatedTreks />
      <TravelArrangement />
      <TravellerMoments />
      <TravelInspiration />
      <FAQSection />
      <Affiliations />
    </main>
  );
}