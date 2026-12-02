"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import Container from "@/components/ui/Container";
import DealCard from "@/components/trips/DealCard";

import { deals } from "@/data/deals";
import type { DealCategory } from "@/types/deal";

const categories: readonly {
  label: string;
  value: DealCategory;
}[] = [
  {
    label: "Top Deals",
    value: "top-deals",
  },
  {
    label: "Featured Treks",
    value: "featured-treks",
  },
  {
    label: "Top Tours",
    value: "top-tours",
  },
  {
    label: "About Nepal",
    value: "about-nepal",
  },
  {
    label: "Adventure Deals",
    value: "adventure-deals",
  },
  {
    label: "Group Offers",
    value: "group-offers",
  },
];

export default function FeaturedDeals() {
  const [activeCategory, setActiveCategory] =
    useState<DealCategory>("top-deals");

  const filteredDeals = deals
    .filter((deal) =>
      deal.categories.includes(activeCategory),
    )
    .slice(0, 6);

  return (
    <section
      id="featured-deals"
      aria-label="Featured travel deals"
      className="bg-white py-5"
    >
      <Container>
        {/* Category navigation */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div
            role="group"
            aria-label="Filter travel deals"
            className="flex max-w-full items-center overflow-x-auto pb-1"
          >
            {categories.map((category) => {
              const isActive =
                activeCategory === category.value;

              return (
                <button
                  key={category.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() =>
                    setActiveCategory(category.value)
                  }
                  className={`shrink-0 cursor-pointer rounded-full border px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                    isActive
                      ? "border-primary bg-primary text-white"
                      : "border-border bg-white text-primary hover:bg-surface"
                  }`}
                >
                  {category.label}
                </button>
              );
            })}
          </div>

          {/* View all deals */}
          <Link
            href={`/trips?category=${activeCategory}`}
            className="flex shrink-0 items-center gap-2 text-xs font-semibold text-primary transition-colors hover:text-secondary"
          >
            View All Deals
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>

        {/* Trip cards */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {filteredDeals.map((deal) => (
            <DealCard
              key={deal.id}
              deal={deal}
            />
          ))}
        </div>

        {/* Empty state */}
        {filteredDeals.length === 0 && (
          <p className="py-10 text-center text-sm text-muted">
            No trips available in this category.
          </p>
        )}
      </Container>
    </section>
  );
}