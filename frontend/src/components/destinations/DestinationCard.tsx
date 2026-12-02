import Image from "next/image";
import Link from "next/link";
import { CircleArrowRight } from "lucide-react";

import type { Destination } from "@/types/destination";

type DestinationCardProps = {
  destination: Destination;
};

export default function DestinationCard({
  destination,
}: DestinationCardProps) {
  return (
    <Link
      href={destination.href}
      className="group relative block aspect-[16/10] overflow-hidden rounded-lg bg-primary shadow-sm transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
    >
      {/* Destination photograph */}
      <Image
        src={destination.image}
        alt=""
        fill
        sizes="(min-width: 1440px) 209px, (min-width: 1280px) 17vw, (min-width: 768px) 33vw, 50vw"
        className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-105"
      />

      {/* Dark gradient for text readability */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-black/85 via-black/15 to-transparent"
      />

      {/* Destination name and arrow */}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-3 text-white">
        <h3 className="text-sm font-bold sm:text-base">
          {destination.name}
        </h3>

        <CircleArrowRight
          size={19}
          aria-hidden="true"
          className="shrink-0 transition-transform motion-safe:group-hover:translate-x-0.5"
        />
      </div>
    </Link>
  );
}