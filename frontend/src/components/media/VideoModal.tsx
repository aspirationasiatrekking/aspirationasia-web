"use client";

import { useEffect, useRef } from "react";
import { X, VideoOff } from "lucide-react";

import type { TravellerVideo } from "@/types/video";

type VideoModalProps = {
  video: TravellerVideo;
  onClose: () => void;
};

export default function VideoModal({
  video,
  onClose,
}: VideoModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) return;

    if (!dialog.open) {
      dialog.showModal();
    }

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow =
        previousOverflow;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="video-modal-heading"
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-4xl overflow-hidden rounded-xl bg-primary p-0 text-white shadow-2xl backdrop:bg-black/80"
    >
      {/* Modal header */}
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <h2
          id="video-modal-heading"
          className="text-lg font-semibold"
        >
          {video.title}
        </h2>

        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close video"
          className="flex size-10 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/10"
        >
          <X size={24} aria-hidden="true" />
        </button>
      </div>

      {/* Video player */}
      {video.videoUrl ? (
        <video
          src={video.videoUrl}
          poster={video.thumbnail}
          controls
          autoPlay
          playsInline
          className="aspect-video max-h-[70dvh] w-full bg-black object-contain"
        >
          Your browser does not support video playback.
        </video>
      ) : (
        <div className="flex aspect-video flex-col items-center justify-center gap-4 bg-black p-6 text-center">
          <VideoOff
            size={40}
            className="text-white/60"
            aria-hidden="true"
          />

          <p className="text-lg font-semibold">
            Video Coming Soon
          </p>

          <p className="text-sm text-white/70">
            This travel experience will be available shortly.
          </p>
        </div>
      )}
    </dialog>
  );
}