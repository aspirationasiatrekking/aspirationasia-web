import Link from "next/link";
import { ArrowRight } from "lucide-react";

import Container from "@/components/ui/Container";
import DestinationCard from "@/components/destinations/DestinationCard";
import { destinations } from "@/data/destinations";

export default function TopDestinations() {
  return (
    <section
      aria-labelledby="destinations-heading"
      className="bg-white pt-6 pb-3"
    >
      <Container>
        {/* Section heading */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2
            id="destinations-heading"
            className="text-xl font-bold text-primary sm:text-2xl"
          >
            Our Top Notch Destinations
          </h2>

          <Link
            href="/destinations"
            className="flex items-center gap-2 text-xs font-semibold text-primary transition-colors hover:text-secondary sm:text-sm"
          >
            View All Destinations

            <ArrowRight
              size={16}
              aria-hidden="true"
            />
          </Link>
        </div>

        {/* Destination cards */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {destinations.map((destination) => (
            <DestinationCard
              key={destination.id}
              destination={destination}
            />
          ))}
        </div>
      </Container>
    </section>
  );
}