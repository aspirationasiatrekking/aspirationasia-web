"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { CalendarDays, CircleCheck, CircleHelp, CircleX, ClipboardList, Map, Route, Info } from "lucide-react";

const sections = {
  overview: { label: "Overview", icon: Info },
  itinerary: { label: "Itinerary", icon: Route },
  inclusions: { label: "Includes", icon: CircleCheck },
  exclusions: { label: "Excludes", icon: CircleX },
  "trip-map": { label: "Map", icon: Map },
  "trip-departures": { label: "Trip dates", icon: CalendarDays },
  "booking-information": { label: "Booking info", icon: ClipboardList },
  faqs: { label: "FAQs", icon: CircleHelp },
} as const;
type SectionId = keyof typeof sections;
const selector = Object.keys(sections).map(id => "#" + id).join(",");

export default function TripSectionNavigation({ contentRef }: { contentRef: RefObject<HTMLDivElement | null> }) {
  const navRef = useRef<HTMLElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const [ids, setIds] = useState<SectionId[]>([]);
  const [current, setCurrent] = useState<SectionId | null>(null);

  useEffect(() => {
    const root = contentRef.current;
    if (!root) return;
    let frame = 0;
    const update = () => {
      const elements = Array.from(root.querySelectorAll<HTMLElement>(selector));
      const next = elements.map(element => element.id as SectionId);
      setIds(old => old.join("|") === next.join("|") ? old : next);
      if (!elements.length) { setCurrent(null); return; }
      const threshold = Math.max(0, navRef.current?.getBoundingClientRect().bottom ?? 0) + 24;
      let active = elements[0];
      for (const element of elements) {
        if (element.getBoundingClientRect().top <= threshold) active = element;
      }
      if (root.getBoundingClientRect().bottom <= window.innerHeight && elements[elements.length - 1].getBoundingClientRect().top < window.innerHeight * 0.7) {
        active = elements[elements.length - 1];
      }
      setCurrent(active.id as SectionId);
    };
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; update(); });
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(root);
    const mutations = new MutationObserver(schedule);
    mutations.observe(root, { childList: true, subtree: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      mutations.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [contentRef]);

  useEffect(() => {
    const strip = stripRef.current;
    const link = strip?.querySelector<HTMLElement>('[aria-current="location"]');
    if (!strip || !link) return;
    const outer = strip.getBoundingClientRect(), inner = link.getBoundingClientRect();
    if (inner.left < outer.left) strip.scrollLeft += inner.left - outer.left;
    else if (inner.right > outer.right) strip.scrollLeft += inner.right - outer.right;
  }, [current]);

  if (!ids.length) return null;
  return <nav ref={navRef} aria-label="Trip sections" className="sticky top-[var(--trip-nav-top,0px)] z-20 mt-5 rounded-xl border border-blue-100 bg-white/95 shadow-sm backdrop-blur">
    <div ref={stripRef} className="flex items-stretch gap-1 overflow-x-auto px-2 [scrollbar-width:thin]">
      {ids.map(id => {
        const { label, icon: Icon } = sections[id];
        return <a href={"#" + id} key={id} aria-current={current === id ? "location" : undefined} className={`flex shrink-0 items-center gap-2 whitespace-nowrap border-b-[3px] px-3.5 py-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${current === id ? "border-blue-700 bg-blue-50 text-blue-800" : "border-transparent text-slate-600 hover:bg-blue-50/60 hover:text-blue-800"}`}><Icon size={17} className="shrink-0"/>{label}</a>;
      })}
    </div>
  </nav>;
}
