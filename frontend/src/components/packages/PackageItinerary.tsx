"use client";

import { Bed, ChevronDown, Info, Utensils } from "lucide-react";
import type { ItineraryDayDisplay } from "@/types/package-itinerary";
import { FACT_ICONS } from "./PackageOverview";
import PackageGallery from "./PackageGallery";
import RichTextView from "./RichTextView";

export default function PackageItinerary({ days, imageBase }: {
  days: ItineraryDayDisplay[];
  imageBase: string;
}) {
  if (!days.length) return null;
  function setAll(open: boolean) {
    for (const day of days) {
      const element = document.getElementById(`itinerary-day-${day.id}`);
      if (element instanceof HTMLDetailsElement) element.open = open;
    }
  }
  return (
    <section id="itinerary" className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold tracking-tight text-blue-950 sm:text-2xl">Itinerary</h2><div className="flex gap-2"><button type="button" onClick={() => setAll(true)} className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-800">Expand all</button><button type="button" onClick={() => setAll(false)} className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-800">Collapse all</button></div></div>
      <nav aria-label="Quick itinerary" className="mb-5 rounded-xl border border-blue-100 bg-white p-4">
        <h3 className="mb-3 font-semibold text-slate-900">Quick itinerary</h3>
        <ol className="space-y-2">
          {days.map(day => <li key={day.id}>
            <a href={`#itinerary-day-${day.id}`} onClick={() => { const detail = document.getElementById(`itinerary-day-${day.id}`); if (detail instanceof HTMLDetailsElement) detail.open = true; }} className="flex gap-3 text-sm text-slate-700 hover:text-sky-800 hover:underline">
              <span className="w-16 shrink-0 font-semibold text-sky-800">Day {day.day_number}</span><span>{day.title}</span>
            </a>
          </li>)}
        </ol>
      </nav>
      <div className="space-y-3">
        {days.map((day, index) => (
          <details key={day.id} id={`itinerary-day-${day.id}`} open={index === 0} className="group rounded-xl border border-blue-100 bg-white shadow-sm">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
              <span className="shrink-0 rounded-lg bg-blue-100 px-3 py-2 text-sm font-semibold text-blue-900">Day {day.day_number}</span>
              <h3 className="min-w-0 flex-1 font-semibold text-slate-900">{day.title}</h3>
              <ChevronDown size={18} className="shrink-0 text-slate-500 transition-transform group-open:rotate-180"/>
            </summary>
            <div className="border-t border-blue-100 p-4 sm:p-5">
              {day.metrics.length > 0 && <dl className="mb-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {day.metrics.map((metric, i) => {
                  const Icon = Object.hasOwn(FACT_ICONS, metric.icon) ? FACT_ICONS[metric.icon as keyof typeof FACT_ICONS] : Info;
                  return <div key={i} className="flex items-center gap-3 rounded-lg border border-blue-100 bg-blue-50/60 p-3">
                    <Icon size={19} className="shrink-0 text-sky-800"/>
                    <div className="min-w-0"><dt className="break-words text-xs text-slate-600">{metric.label}</dt><dd className="break-words text-sm font-semibold text-slate-900">{metric.value}</dd></div>
                  </div>;
                })}
              </dl>}
              <RichTextView content={day.description}/>
              <PackageGallery compact packageTitle={day.title} images={day.images.map(image => ({
                ...image, src: `${imageBase}/${day.id}/images/${image.id}/file`,
              }))}/>
              {(day.accommodation || day.meals) && <dl className="mt-4 grid gap-3 rounded-lg border border-blue-100 bg-blue-50/70 p-3 sm:grid-cols-2">
                {day.accommodation && <div className="flex items-start gap-2 text-sm"><Bed size={18} className="mt-0.5 shrink-0 text-sky-800"/><div><dt className="font-medium text-slate-900">Accommodation</dt><dd className="break-words text-slate-600">{day.accommodation}</dd></div></div>}
                {day.meals && <div className="flex items-start gap-2 text-sm"><Utensils size={18} className="mt-0.5 shrink-0 text-sky-800"/><div><dt className="font-medium text-slate-900">Meals</dt><dd className="break-words text-slate-600">{day.meals}</dd></div></div>}
              </dl>}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
