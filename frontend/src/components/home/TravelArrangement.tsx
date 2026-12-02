import Image from "next/image";
import { CircleCheck, ShieldCheck } from "lucide-react";

import Container from "@/components/ui/Container";

const benefits = [
  "Customized Travel Plans",
  "Experienced Local Guides",
  "Safe & Comfortable Travel",
  "24/7 Travel Support",
] as const;

export default function TravelArrangement() {
  return (
    <section
      aria-labelledby="travel-arrangement-heading"
      className="bg-primary py-6 text-white lg:py-8"
    >
      <Container>
        <div className="grid items-center gap-6 lg:grid-cols-2 lg:gap-10">

          {/* Left side: Content */}
          <div>
            <h2
              id="travel-arrangement-heading"
              className="text-2xl font-bold sm:text-3xl"
            >
              Get Best Travel Arrangement
            </h2>

            {/* Supporting description */}
            <p className="mt-3 text-sm leading-relaxed text-white/85">
              Experience seamless adventures with our expert
              local team.
            </p>

            {/* Four benefits: two columns */}
            <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-4">
              {benefits.map((benefit) => (
                <li
                  key={benefit}
                  className="flex items-center gap-2"
                >
                  <CircleCheck
                    size={18}
                    className="shrink-0 text-white"
                    aria-hidden="true"
                  />

                  <span className="text-xs font-medium sm:text-sm">
                    {benefit}
                  </span>
                </li>
              ))}
            </ul>

            {/* Trust message */}
            <div className="mt-6 flex items-center gap-4 border-t border-white/20 pt-5">
              <ShieldCheck
                size={44}
                className="shrink-0 text-white"
                aria-hidden="true"
              />

              <div>
                <p className="text-xl font-bold sm:text-2xl">
                  10+ Years of Experience
                </p>

                <p className="mt-1 text-xs text-white/75 sm:text-sm">
                  Your trusted travel partner in the Himalayas.
                </p>
              </div>
            </div>
          </div>

          {/* Right side: Company photograph */}
          <div className="relative aspect-[16/9] overflow-hidden rounded-lg">
            <Image
              src="/images/about/trekking-team.jpg"
              alt="Aspiration Asia trekking team and travellers"
              fill
              sizes="(min-width: 1440px) 640px, (min-width: 1024px) 50vw, 100vw"
              className="object-cover"
            />
          </div>

        </div>
      </Container>
    </section>
  );
}