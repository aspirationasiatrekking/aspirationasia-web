import Image from "next/image";
import Link from "next/link";
import { Clock3, Mountain, Star } from "lucide-react";

import type { Deal } from "@/types/deal";

type DealCardProps = {
  deal: Deal;
  variant?: "deal" | "rated";
};

const priceFormatter = new Intl.NumberFormat("en-US");

export default function DealCard({
  deal,
  variant = "deal",
}: DealCardProps) {
  const isRated = variant === "rated";

  const discount =
    deal.originalPrice > 0 &&
    deal.discountedPrice < deal.originalPrice
      ? Math.round(
          ((deal.originalPrice - deal.discountedPrice) /
            deal.originalPrice) *
            100,
        )
      : 0;

  return (
    <Link
      href={`/trips/${deal.slug}`}
      className="group block h-full overflow-hidden rounded-lg border border-border bg-white transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
    >
      {/* Trip photograph */}
      <div
        className={`relative overflow-hidden ${
          isRated ? "aspect-[16/9]" : "aspect-[3/2]"
        }`}
      >
        <Image
          src={deal.image}
          alt={deal.title}
          fill
          sizes="(min-width: 1280px) 220px, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
          className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
        />

        {/* Discount badge */}
        {!isRated && discount > 0 && (
          <span className="absolute top-2 left-2 rounded-md bg-[#c8102e] px-2.5 py-1 text-xs font-bold text-white">
            {discount}% OFF
          </span>
        )}

        {/* Traveller rating badge */}
        {isRated && deal.rating !== undefined && (
          <span className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-secondary px-2 py-1 text-[10px] font-bold text-white">
            <Star
              size={11}
              fill="currentColor"
              aria-hidden="true"
            />

            <span>
              {deal.rating.toFixed(1)}
            </span>

            {deal.reviewCount !== undefined && (
              <span>
                ({priceFormatter.format(deal.reviewCount)})
              </span>
            )}
          </span>
        )}
      </div>

      {/* Trip information */}
      <div className="space-y-2 p-2.5">
        <h3
          className={`text-sm leading-5 font-bold text-foreground group-hover:text-secondary ${
            isRated ? "" : "min-h-10"
          }`}
        >
          {deal.title}
        </h3>

        {/* Duration and difficulty */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-foreground">
          <span className="flex items-center gap-1">
            <Clock3 size={12} aria-hidden="true" />
            {deal.duration} Days
          </span>

          <span aria-hidden="true" className="text-border">
            |
          </span>

          <span className="flex items-center gap-1">
            <Mountain size={12} aria-hidden="true" />
            {deal.difficulty}
          </span>
        </div>

        {/* Pricing */}
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
          <span className="text-[10px] text-muted">
            From
          </span>

          {!isRated && discount > 0 && (
            <span className="text-[10px] text-muted line-through">
              US$ {priceFormatter.format(deal.originalPrice)}
            </span>
          )}

          <span className="text-sm font-bold text-[#c8102e]">
            US${" "}
            {priceFormatter.format(
              isRated
                ? deal.originalPrice
                : deal.discountedPrice,
            )}
          </span>
        </div>

        {!isRated && (
          <p className="text-[10px] text-muted">
            per person
          </p>
        )}
      </div>
    </Link>
  );
}