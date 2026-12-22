"use client";

import { useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Departure } from "@/types/package-details";
import { formatTravelDate, kathmanduDate, monthCells, monthIndex, monthKey, selectable, tripEndDate, isWithinTrip } from "@/lib/packages/departure-calendar";

const labels = { available: "Fixed departure", guaranteed: "Guaranteed", sold_out: "Sold out", cancelled: "Cancelled" };
const colors = {
  available: "border-sky-300 bg-sky-100 text-sky-900",
  guaranteed: "border-emerald-300 bg-emerald-100 text-emerald-900",
  sold_out: "border-slate-200 bg-slate-100 text-slate-400 line-through",
  cancelled: "border-rose-200 bg-rose-50 text-rose-400 line-through",
};

function subscribe(callback: () => void) {
  const interval = window.setInterval(callback, 30000);
  window.addEventListener("focus", callback);
  return () => { window.clearInterval(interval); window.removeEventListener("focus", callback); };
}

export function useKathmanduDate() {
  return useSyncExternalStore(subscribe, () => kathmanduDate(new Date()), () => "");
}

export default function DepartureCalendar({ departures, selectedDate, onSelect, durationDays = 1 }: {
  departures: Departure[];
  durationDays?: number;
  selectedDate?: string;
  onSelect?: (date: string) => void;
}) {
  const today = useKathmanduDate();
  const [cursor, setCursor] = useState<number | null>(null);
  const [localDate, setLocalDate] = useState("");
  const [hoveredDate, setHoveredDate] = useState("");
  const selection = selectedDate ?? localDate;
  const dates = new Map(departures.map(item => [item.start_date, item]));
  if (!today) return <p className="py-8 text-sm text-slate-500">Loading travel dates…</p>;

  const firstMonth = monthIndex(today);
  const lastMonth = Math.min(9998 * 12 + 11, Math.max(firstMonth + 60, ...departures.map(item => monthIndex(item.start_date))));
  const month = Math.min(lastMonth, Math.max(firstMonth, cursor ?? (selection ? monthIndex(selection) : firstMonth)));
  const chosen = dates.get(selection);
  const validSelection = selection && selectable(selection, today, chosen);
  const selectedEnd = validSelection ? tripEndDate(selection, durationDays) : "";
  const hoverStart = hoveredDate && selectable(hoveredDate, today, dates.get(hoveredDate)) ? hoveredDate : "";
  const hoverEnd = tripEndDate(hoverStart, durationDays);

  function renderMonth(index: number) {
    const heading = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(monthKey(index) + "-01T00:00:00Z"));
    return (
      <div className="min-w-0">
        <h3 className="mb-3 text-center text-sm font-semibold text-slate-800">{heading}</h3>
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(day => <span key={day} className="py-1 text-xs font-medium text-slate-500">{day}</span>)}
          {monthCells(index).map((date, i) => {
            if (!date) return <span key={`empty-${i}`}/>;
            const entry = dates.get(date);
            const enabled = selectable(date, today, entry);
            const active = enabled && selection === date;
            const inSelectedRange = !!validSelection && isWithinTrip(date, selection, durationDays);
            const inHoverRange = !!hoverStart && isWithinTrip(date, hoverStart, durationDays);
            const end = date === selectedEnd || date === hoverEnd;
            const status = entry ? labels[entry.status] + (entry.remaining != null && entry.status !== "cancelled" ? ", " + entry.remaining + " seats remaining" : "") : "Custom date";
            return <button key={date} type="button" disabled={!enabled}
              aria-label={`${formatTravelDate(date)}, ${date < today ? "Past date" : status}${date === today ? ", today" : ""}${inSelectedRange ? ", part of selected trip" : ""}`}
              aria-pressed={active}
              onMouseEnter={() => setHoveredDate(enabled ? date : "")}
              onMouseLeave={() => setHoveredDate("")}
              onFocus={() => setHoveredDate(date)}
              onBlur={() => setHoveredDate("")}
              onClick={() => {
                if (onSelect) onSelect(date); else setLocalDate(date);
                setHoveredDate("");
              }}
              className={`relative min-h-10 rounded-lg border text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${date < today ? "border-transparent text-slate-300" : active ? "border-blue-800 bg-blue-800 text-white ring-2 ring-blue-200" : inSelectedRange ? "border-blue-300 bg-blue-100 text-blue-900" : inHoverRange ? "border-blue-300 bg-blue-50 text-blue-800" : entry ? colors[entry.status] : "border-slate-200 bg-white text-slate-700"} ${!enabled ? "cursor-not-allowed" : "hover:border-blue-600"} ${!enabled && (inSelectedRange || inHoverRange) ? "line-through opacity-70" : ""} ${end && !active ? "ring-1 ring-inset ring-blue-400" : ""}`}>
              {Number(date.slice(-2))}{date === today && <span className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-current"/>}
            </button>;
          })}
        </div>
      </div>
    );
  }

  return (
    <section id="trip-departures" className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-6">
      <h2 className="text-xl font-semibold text-slate-900">Choose your departure</h2>
      <p className="mt-1 text-sm text-slate-600">Select a fixed departure or request a custom travel date.</p>
      <div className="my-5 flex items-center justify-between gap-2">
        <button type="button" aria-label="Previous month" disabled={month <= firstMonth} onClick={() => { setHoveredDate(""); setCursor(month - 1); }} className="rounded-lg border border-slate-200 p-2 text-sky-900 disabled:opacity-30"><ChevronLeft size={20}/></button>
        <input aria-label="Choose month and year" type="month" min={monthKey(firstMonth)} max={monthKey(lastMonth)} value={monthKey(month)} onChange={event => { if (/^\d{4}-\d{2}$/.test(event.target.value)) { setHoveredDate(""); setCursor(monthIndex(event.target.value)); } }} className="min-w-0 rounded-lg border border-slate-200 bg-white p-2 text-sm text-slate-800"/>
        <button type="button" aria-label="Next month" disabled={month >= lastMonth} onClick={() => { setHoveredDate(""); setCursor(month + 1); }} className="rounded-lg border border-slate-200 p-2 text-sky-900 disabled:opacity-30"><ChevronRight size={20}/></button>
      </div>
      <div className="grid gap-6 rounded-xl border border-blue-100 bg-white p-3 sm:p-4 xl:grid-cols-2">
        {renderMonth(month)}
        {month < lastMonth && <div className="hidden xl:block">{renderMonth(month + 1)}</div>}
      </div>
      <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
        {Object.entries(labels).map(([status, label]) => <span className="inline-flex items-center gap-1.5" key={status}><span className={`size-3 rounded-sm border ${colors[status as Departure["status"]]}`}/>{label}</span>)}
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm border border-slate-300 bg-white"/>Custom date</span>
      </div>
      <p className="mt-3 text-xs text-slate-600">Blue shading shows the {durationDays}-day trip period; availability refers to departure start dates only.</p>
      <p className="mt-2 min-h-5 text-xs font-medium text-blue-800">{hoverStart && hoverEnd ? `Preview: ${formatTravelDate(hoverStart)} – ${formatTravelDate(hoverEnd)}` : "Choose a start date to see the trip period."}</p>
      <div aria-live="polite" className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
        {validSelection ? <><strong>{formatTravelDate(selection)}{selectedEnd && selectedEnd !== selection ? ` – ${formatTravelDate(selectedEnd)}` : ""}</strong> · {durationDays} {durationDays === 1 ? "day" : "days"} · {chosen ? labels[chosen.status] : "Request availability"}{chosen?.remaining != null && <span> · {chosen.remaining} seats remaining</span>}{chosen?.note && <p className="mt-1">{chosen.note}</p>}</> : "Select an available date to continue."}
      </div>
    </section>
  );
}
