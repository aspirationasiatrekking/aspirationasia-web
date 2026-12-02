import Image from "next/image";

import Container from "@/components/ui/Container";
import { affiliations } from "@/data/affiliations";

export default function Affiliations() {
  return (
    <section
      aria-labelledby="affiliations-heading"
      className="bg-white py-5"
    >
      <Container>
        {/* Section heading */}
        <h2
          id="affiliations-heading"
          className="mb-4 text-center text-sm font-bold text-primary sm:text-base"
        >
          Our Affiliations & Memberships
        </h2>

        {/* Association logos */}
        <ul className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4 sm:gap-x-12 lg:gap-x-16">
          {affiliations.map((affiliation) => (
            <li
              key={affiliation.id}
              className="flex items-center justify-center"
            >
              <Image
                src={affiliation.image}
                alt={affiliation.name}
                width={160}
                height={64}
                className="h-10 w-auto max-w-[110px] object-contain sm:h-14 sm:max-w-[160px]"
              />
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}