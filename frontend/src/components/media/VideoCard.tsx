import Image from "next/image";
import { Play } from "lucide-react";

import type { TravellerVideo } from "@/types/video";

type VideoCardProps = {
  video: TravellerVideo;
  onPlay: (video: TravellerVideo) => void;
};

export default function VideoCard({
  video,
  onPlay,
}: VideoCardProps) {
  return (
    <button
      type="button"
      onClick={() => onPlay(video)}
      aria-label={`Watch ${video.title}`}
      aria-haspopup="dialog"
      className="group relative block aspect-video w-full cursor-pointer overflow-hidden rounded-lg bg-primary text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
    >
      {/* Video thumbnail */}
      <Image
        src={video.thumbnail}
        alt=""
        fill
        sizes="(min-width: 1280px) 220px, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
        className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
      />

      {/* Gradient overlay */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-black/80 via-black/10 to-transparent"
      />

      {/* Centered play button */}
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-white text-primary shadow-md transition-transform motion-safe:group-hover:scale-110">
          <Play
            size={18}
            fill="currentColor"
            className="ml-0.5"
            aria-hidden="true"
          />
        </span>
      </div>

      {/* Bottom title and duration */}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 p-2 text-white">
        <span className="text-xs font-semibold">
          {video.title}
        </span>

        <span className="shrink-0 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-medium">
          {video.duration}
        </span>
      </div>
    </button>
  );
}