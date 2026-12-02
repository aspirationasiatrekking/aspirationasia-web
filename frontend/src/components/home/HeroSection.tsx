import Image from "next/image";
import { Timer } from "lucide-react";

import Container from "@/components/ui/Container";
import TripSearchForm from "@/components/home/TripSearchForm";
import { Suspense } from "react";
import TravelHeadline from "@/components/home/TravelHeadline";

export default function HeroSection() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative isolate overflow-hidden bg-primary text-white"
    >
      {/* Original hero photograph */}
      <Image
        src="/images/hero/homepage-hero.jpg"
        alt=""
        fill
        preload
        sizes="100vw"
        className="object-cover object-center"
      />

      {/* Blue color overlay */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-sky-900/50 mix-blend-color"
      />

      {/* Subtle contrast overlay */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-slate-950/15"
      />

      {/* Hero content */}
      <Container className="relative z-10 flex min-h-[380px] flex-col items-center justify-center py-10 text-center lg:min-h-[400px]">

        {/* Deal countdown badge */}
        <div className="mb-4 inline-flex items-center gap-3 rounded-full bg-[#c8102e] px-5 py-2 text-sm font-semibold shadow-md">
          <Timer size={17} aria-hidden="true" />

          <span>Deals Ends In</span>

          <span className="font-bold tabular-nums">
            00:00:00
          </span>
        </div>

        {/* Main headline */}
        <h1
  id="hero-heading"
  className="text-3xl leading-tight font-bold drop-shadow-lg sm:text-4xl lg:text-5xl"
>
  <Suspense fallback="Your next adventure is here">
    <TravelHeadline />
  </Suspense>
</h1>

        {/* Supporting text */}
        <p className="mt-3 max-w-2xl text-sm font-medium drop-shadow-md sm:text-lg">
          Discover top Asia tours and treks.
          Explore our latest travel deals.
        </p>

        {/* Search bar */}
        <div className="mt-7 w-full">
          <TripSearchForm />
        </div>

      </Container>
    </section>
  );
}