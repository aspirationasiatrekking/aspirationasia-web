"use client";

import Image from "next/image";

import {
  useId,
  useRef,
  useState,
} from "react";

import {
  ChevronLeft,
  ChevronRight,
  Images,
  X,
} from "lucide-react";

import type {
  GalleryDisplayImage,
} from "@/types/package-gallery";


type Props = {
  images: GalleryDisplayImage[];
  packageTitle: string;
  compact?: boolean;
};


export default function PackageGallery({
  images,
  packageTitle,
  compact = false,
}: Props) {
  const dialogTitleId = useId();
  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const [activeIndex, setActiveIndex] =
    useState<number | null>(null);

  const selectedImage =
    activeIndex === null
      ? undefined
      : images[activeIndex];

  const cover = images[0];

  const supportingImages = images.slice(1, 3);

  function openGallery(index: number) {
    setActiveIndex(index);

    const dialog = dialogRef.current;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }

  function closeGallery() {
    dialogRef.current?.close();
    setActiveIndex(null);
  }

  function changeImage(direction: number) {
    setActiveIndex((current) => {
      if (
        current === null ||
        images.length === 0
      ) {
        return current;
      }

      return (
        (current + direction + images.length) %
        images.length
      );
    });
  }

  if (!cover) {
    return null;
  }

  return (
    <section
      aria-label={`${packageTitle} photographs`}
      className="my-6"
    >
      {compact ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {images.map((image, index) => (
            <button key={image.id} type="button" aria-label={`Open photograph ${index + 1}`}
              onClick={() => openGallery(index)} className="relative aspect-video overflow-hidden rounded-lg bg-slate-100">
              <Image src={image.src} alt={image.alt_text || packageTitle} fill unoptimized
                sizes="(min-width: 640px) 33vw, 100vw" className="object-cover"/>
            </button>
          ))}
        </div>
      ) : (
      <div className="relative overflow-hidden rounded-xl">
        <div
          className={`grid gap-1.5 ${
            supportingImages.length > 0
              ? "md:h-[440px] md:grid-cols-3"
              : ""
          }`}
        >
          {/* Cover photograph */}
          <button
            type="button"
            aria-label="Open cover photograph"
            onClick={() => openGallery(0)}
            className={`group relative block w-full overflow-hidden bg-slate-100 ${
              supportingImages.length > 0
                ? "aspect-[4/3] md:col-span-2 md:aspect-auto"
                : "aspect-video max-h-[500px]"
            }`}
          >
            <Image
              src={cover.src}
              alt={
                cover.alt_text ||
                packageTitle
              }
              width={cover.width}
              height={cover.height}
              unoptimized
              loading="eager"
              fetchPriority="high"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.025]"
            />
          </button>

          {/* Supporting photographs */}
          {supportingImages.length > 0 && (
            <div
              className={`hidden min-h-0 gap-1.5 md:grid ${
                supportingImages.length === 2
                  ? "grid-rows-2"
                  : "grid-rows-1"
              }`}
            >
              {supportingImages.map(
                (image, index) => (
                  <button
                    key={image.id}
                    type="button"
                    aria-label={`Open photograph ${index + 2}`}
                    onClick={() =>
                      openGallery(index + 1)
                    }
                    className="group relative min-h-0 overflow-hidden bg-slate-100"
                  >
                    <Image
                      src={image.src}
                      alt={
                        image.alt_text ||
                        `${packageTitle} photograph ${index + 2}`
                      }
                      width={image.width}
                      height={image.height}
                      unoptimized
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  </button>
                )
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => openGallery(0)}
          className="absolute bottom-4 right-4 flex items-center gap-2 rounded-lg border border-white/30 bg-white/95 px-4 py-2.5 text-sm font-medium text-slate-800 shadow-md transition hover:bg-white"
        >
          <Images size={17} />

          {images.length > 1
            ? `View all ${images.length} photos`
            : "View photo"}
        </button>
      </div>

      )}

      {/* Fullscreen viewer */}
      <dialog
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        onClose={() => setActiveIndex(null)}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            changeImage(-1);
          }

          if (event.key === "ArrowRight") {
            event.preventDefault();
            changeImage(1);
          }
        }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-slate-950 p-0 text-white backdrop:bg-black/90"
      >
        <div className="flex h-full flex-col">
          {/* Viewer header */}
          <header className="flex items-center justify-between gap-4 px-5 py-4 md:px-8">
            <div className="min-w-0">
              <h2
                id={dialogTitleId}
                className="truncate text-sm font-medium md:text-base"
              >
                {packageTitle}
              </h2>

              <p
                aria-live="polite"
                className="mt-1 text-xs text-white/60"
              >
                {(activeIndex ?? 0) + 1}
                {" / "}
                {images.length}
              </p>
            </div>

            <button
              type="button"
              aria-label="Close gallery"
              onClick={closeGallery}
              className="shrink-0 rounded-full bg-white/10 p-2.5 transition hover:bg-white/20"
            >
              <X size={23} />
            </button>
          </header>

          {/* Main image */}
          <div className="flex min-h-0 flex-1 items-center justify-center gap-2 px-3 md:gap-5 md:px-8">
            {images.length > 1 && (
              <button
                type="button"
                aria-label="Previous image"
                onClick={() => changeImage(-1)}
                className="shrink-0 rounded-full bg-white/10 p-2 transition hover:bg-white/20 md:p-3"
              >
                <ChevronLeft size={26} />
              </button>
            )}

            <div className="flex h-full min-w-0 flex-1 items-center justify-center overflow-hidden">
              {selectedImage && (
                <Image
                  key={selectedImage.id}
                  src={selectedImage.src}
                  alt={
                    selectedImage.alt_text ||
                    packageTitle
                  }
                  width={selectedImage.width}
                  height={selectedImage.height}
                  unoptimized
                  className="max-h-full max-w-full object-contain"
                />
              )}
            </div>

            {images.length > 1 && (
              <button
                type="button"
                aria-label="Next image"
                onClick={() => changeImage(1)}
                className="shrink-0 rounded-full bg-white/10 p-2 transition hover:bg-white/20 md:p-3"
              >
                <ChevronRight size={26} />
              </button>
            )}
          </div>

          {/* Image caption */}
          <div className="px-5 py-3 text-center text-sm text-white/80">
            {selectedImage?.alt_text}
          </div>

          {/* Thumbnail navigation */}
          {images.length > 1 && (
            <div className="mx-auto flex w-full max-w-4xl gap-2 overflow-x-auto px-4 pb-6 pt-2">
              {images.map((image, index) => (
                <button
                  key={image.id}
                  type="button"
                  aria-label={`View photograph ${index + 1}`}
                  aria-pressed={activeIndex === index}
                  onClick={() =>
                    setActiveIndex(index)
                  }
                  className={`relative h-12 w-20 shrink-0 overflow-hidden rounded-md border-2 transition md:h-16 md:w-24 ${
                    activeIndex === index
                      ? "border-white opacity-100"
                      : "border-transparent opacity-50 hover:opacity-90"
                  }`}
                >
                  <Image
                    src={image.src}
                    alt={
                      image.alt_text ||
                      `Photograph ${index + 1}`
                    }
                    fill
                    unoptimized
                    sizes="96px"
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </dialog>
    </section>
  );
}