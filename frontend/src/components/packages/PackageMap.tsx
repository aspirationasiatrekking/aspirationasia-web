"use client";

import Image from "next/image";
import { Maximize2, Minus, Plus, RotateCcw, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { PackageMapPublic } from "@/types/package-map";

const control = "inline-flex min-h-10 min-w-10 items-center justify-center rounded-md border border-slate-600 px-3 text-white hover:bg-slate-700 disabled:opacity-40";

export default function PackageMap({ image, imageBase }: { image: PackageMapPublic | null; imageBase: string }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [zoom, setZoom] = useState(1);
  const imageId = image?.id;

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth && el.clientHeight) setSize({ width: el.clientWidth, height: el.clientHeight });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [imageId]);

  if (!image) return null;
  const src = `${imageBase}/${image.id}/file`;
  const alt = image.alt_text || "Trip route map";
  const fit = Math.min(size.width / image.width, size.height / image.height);
  const width = Math.max(1, image.width * fit * zoom);
  const height = Math.max(1, image.height * fit * zoom);

  function open() {
    setZoom(1);
    dialog.current?.showModal();
    if (viewport.current) {
      setSize({ width: viewport.current.clientWidth, height: viewport.current.clientHeight });
      viewport.current.scrollTo(0, 0);
    }
  }

  function changeZoom(value: number) {
    const el = viewport.current;
    const next = Math.min(4, Math.max(1, value));
    const x = el ? (el.scrollLeft + el.clientWidth / 2) / Math.max(1, el.scrollWidth) : 0.5;
    const y = el ? (el.scrollTop + el.clientHeight / 2) / Math.max(1, el.scrollHeight) : 0.5;
    setZoom(next);
    requestAnimationFrame(() => {
      if (el) el.scrollTo(x * el.scrollWidth - el.clientWidth / 2, y * el.scrollHeight - el.clientHeight / 2);
    });
  }

  return (
    <section id="trip-map" className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-6" aria-label="Trip map">
      <h2 className="mb-4 text-xl font-semibold tracking-tight text-blue-950 sm:text-2xl">Trip map</h2>
      <button type="button" onClick={open} className="group relative block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-left">
        <Image unoptimized src={src} alt={alt} width={image.width} height={image.height} className="max-h-[520px] w-full object-contain" />
        <span className="absolute bottom-3 right-3 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow group-hover:bg-slate-100">
          <Maximize2 size={16} /> View full map
        </span>
      </button>
      <dialog ref={dialog} aria-labelledby={titleId} className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-slate-900 p-0 text-white backdrop:bg-black/80"
        onKeyDown={event => {
          if (event.key === "+" || event.key === "=") { event.preventDefault(); changeZoom(zoom + 0.5); }
          if (event.key === "-") { event.preventDefault(); changeZoom(zoom - 0.5); }
          if (event.key === "0") { event.preventDefault(); changeZoom(1); }
        }}>
        <div className="flex h-full flex-col">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 p-3">
            <h2 id={titleId} className="font-medium">Trip map</h2>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Zoom out" onClick={() => changeZoom(zoom - 0.5)} disabled={zoom <= 1} className={control}><Minus size={18} /></button>
              <span className="min-w-12 text-center text-sm tabular-nums">{Math.round(zoom * 100)}%</span>
              <button type="button" aria-label="Zoom in" onClick={() => changeZoom(zoom + 0.5)} disabled={zoom >= 4} className={control}><Plus size={18} /></button>
              <button type="button" aria-label="Reset zoom" onClick={() => changeZoom(1)} className={control}><RotateCcw size={18} /></button>
              <button type="button" aria-label="Close map" onClick={() => dialog.current?.close()} className={control}><X size={20} /></button>
            </div>
          </header>
          <div ref={viewport} tabIndex={0} aria-label="Map area. Scroll or drag to pan."
            className="min-h-0 flex-1 cursor-grab overflow-auto overscroll-contain active:cursor-grabbing"
            onPointerDown={event => {
              if (event.pointerType !== "mouse" || event.button !== 0) return;
              const el = event.currentTarget;
              drag.current = { x: event.clientX, y: event.clientY, left: el.scrollLeft, top: el.scrollTop };
              el.setPointerCapture(event.pointerId);
            }}
            onPointerMove={event => {
              if (!drag.current) return;
              const d = drag.current;
              event.currentTarget.scrollTo(d.left + d.x - event.clientX, d.top + d.y - event.clientY);
            }}
            onPointerUp={() => { drag.current = null; }}
            onLostPointerCapture={() => { drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }}>
            <div className="grid place-items-center" style={{ width: Math.max(size.width, width), height: Math.max(size.height, height) }}>
              <Image unoptimized src={src} alt={alt} width={image.width} height={image.height} draggable={false} className="max-w-none select-none" style={{ width, height }} />
            </div>
          </div>
          <p className="border-t border-slate-700 p-2 text-center text-xs text-slate-300">Zoom with + / −, then drag or scroll to explore. Esc closes the map.</p>
        </div>
      </dialog>
    </section>
  );
}
