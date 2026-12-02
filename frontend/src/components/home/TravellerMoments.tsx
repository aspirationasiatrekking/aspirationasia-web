"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import Container from "@/components/ui/Container";
import VideoCard from "@/components/media/VideoCard";
import VideoModal from "@/components/media/VideoModal";

import { travellerMoments } from "@/data/travellerMoments";
import type { TravellerVideo } from "@/types/video";

export default function TravellerMoments() {
  const [selectedVideo, setSelectedVideo] =
    useState<TravellerVideo | null>(null);

  return (
    <section
      aria-labelledby="traveller-moments-heading"
      className="bg-white pt-6 pb-3"
    >
      <Container>
        {/* Section heading */}
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2
            id="traveller-moments-heading"
            className="text-xl font-bold text-primary sm:text-2xl"
          >
            Traveller Moments
          </h2>

          <Link
            href="/traveller-moments"
            className="flex shrink-0 items-center gap-2 text-xs font-semibold text-primary transition-colors hover:text-secondary sm:text-sm"
          >
            See More
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>

        {/* Video cards */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {travellerMoments.map((video) => (
            <VideoCard
              key={video.id}
              video={video}
              onPlay={setSelectedVideo}
            />
          ))}
        </div>
      </Container>

      {/* Video modal */}
      {selectedVideo && (
        <VideoModal
          video={selectedVideo}
          onClose={() => setSelectedVideo(null)}
        />
      )}
    </section>
  );
}