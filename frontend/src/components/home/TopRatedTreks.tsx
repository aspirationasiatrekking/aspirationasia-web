import Link from "next/link";
import { ArrowRight } from "lucide-react";

import Container from "@/components/ui/Container";
import DealCard from "@/components/trips/DealCard";
import { topRatedTreks } from "@/data/topRatedTreks";

export default function TopRatedTreks() {
  return (
    <section
      aria-labelledby="top-rated-heading"
      className="bg-white pt-3 pb-6"
    >
      <Container>
        {/* Section heading */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2
            id="top-rated-heading"
            className="text-xl font-bold text-primary sm:text-2xl"
          >
            Top-rated by Travellers
          </h2>

          <Link
            href="/nepal-trekking"
            className="flex items-center gap-2 text-xs font-semibold text-primary transition-colors hover:text-secondary sm:text-sm"
          >
            View All Treks

            <ArrowRight
              size={16}
              aria-hidden="true"
            />
          </Link>
        </div>

        {/* Top-rated trekking packages */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {topRatedTreks.map((trek) => (
            <DealCard
              key={trek.id}
              deal={trek}
              variant="rated"
            />
          ))}
        </div>
      </Container>
    </section>
  );
}