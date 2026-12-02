import Image from "next/image";
import { UsersRound } from "lucide-react";

import Container from "@/components/ui/Container";
import {
  reviewPlatforms,
  travellerStats,
} from "@/data/trust";

export default function TrustSection() {
  return (
    <section
      aria-label="Traveller trust and reviews"
      className="bg-surface py-5"
    >
      <Container>
        <div className="grid grid-cols-2 gap-y-6 lg:grid-cols-4 lg:divide-x lg:divide-border">

          {/* Happy travellers */}
          <div className="flex flex-col items-center justify-center gap-2 px-3 lg:flex-row lg:gap-4">

            <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UsersRound
                size={28}
                aria-hidden="true"
              />
            </div>

            <div className="text-center lg:text-left">
              <p className="text-sm font-bold text-foreground">
                {travellerStats.total} Happy Travellers
              </p>

              <p className="mt-1 text-xs text-muted">
                From {travellerStats.countries} Countries
              </p>
            </div>
          </div>

          {/* Review platforms */}
          {reviewPlatforms.map((platform) => (
            <div
              key={platform.id}
              className="flex flex-col items-center justify-center gap-2 px-3 lg:flex-row lg:gap-4"
            >
              <Image
                src={platform.image}
                alt=""
                width={40}
                height={40}
                className="size-10 shrink-0 object-contain"
              />

              <div className="text-center lg:text-left">
                <h3 className="text-sm font-bold text-foreground">
                  {platform.name}
                </h3>

                <p className="mt-1 text-xs text-foreground">
                  {platform.rating}
                </p>

                <p className="mt-1 text-xs text-muted">
                  {platform.description}
                </p>
              </div>
            </div>
          ))}

        </div>
      </Container>
    </section>
  );
}