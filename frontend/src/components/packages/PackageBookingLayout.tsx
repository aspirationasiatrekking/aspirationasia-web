"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, Clock, Mail, MessageCircle, Users } from "lucide-react";
import type { Departure, PackageDetails } from "@/types/package-details";
import { siteConfig } from "@/config/site";
import { formatTravelDate, selectable, tripEndDate } from "@/lib/packages/departure-calendar";
import DepartureCalendar, { useKathmanduDate } from "./DepartureCalendar";
import PackageCommercialDetails from "./PackageCommercialDetails";
import TripSectionNavigation from "./TripSectionNavigation";
import ReservationForm from "./ReservationForm";

export default function PackageBookingLayout({ details, title, durationDays, children, preview = false, slug }: {
  details: PackageDetails | null;
  title: string;
  durationDays: number;
  children: ReactNode;
  preview?: boolean;
  slug?: string;
}) {
  const today = useKathmanduDate();
  const contentRef = useRef<HTMLDivElement>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [groupSize, setGroupSize] = useState(String(details?.prices[0]?.min_people ?? 1));
  const [availability,setAvailability]=useState<Departure[]|null>(null);
  useEffect(()=>{
    if(!slug||preview)return;
    const key="aspiration.selection."+slug;
    const timer=window.setTimeout(()=>{
      try{const stored=JSON.parse(sessionStorage.getItem(key)??"null");if(stored&&stored.expires>Date.now()){if(typeof stored.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(stored.date))setSelectedDate(stored.date);if(typeof stored.group==="string"&&/^\d{1,4}$/.test(stored.group))setGroupSize(stored.group);}}catch{}
    },0);
    const controller=new AbortController();
    async function refresh(){
      try{const response=await fetch("/api/packages/"+encodeURIComponent(slug!)+"/departures",{cache:"no-store",signal:controller.signal});if(response.ok){const rows=await response.json();if(!controller.signal.aborted&&Array.isArray(rows))setAvailability(rows);}}catch{}
    }
    void refresh();const poll=window.setInterval(refresh,30000);window.addEventListener("focus",refresh);
    return ()=>{window.clearTimeout(timer);window.clearInterval(poll);window.removeEventListener("focus",refresh);controller.abort();};
  },[slug,preview]);
  function persist(date:string,group:string){if(slug&&!preview)try{sessionStorage.setItem("aspiration.selection."+slug,JSON.stringify({date,group,expires:Date.now()+24*60*60*1000}));}catch{}}
  function chooseDate(date:string){setSelectedDate(date);persist(date,groupSize);}
  function chooseGroup(group:string){setGroupSize(group);persist(selectedDate,group);}
  const departures=availability??details?.departures??[];
  const chosen=departures.find(d=>d.start_date===selectedDate);
  const people = Number(groupSize);
  const validGroup = Number.isInteger(people) && people >= 1 && people <= 1000;
  const tier = validGroup ? details?.prices.find(p => people >= p.min_people && people <= p.max_people) : undefined;
  const price = tier ? tier.sale_minor ?? tier.price_minor : null;
  const money = (minor: number) => new Intl.NumberFormat("en", {
    style: "currency", currency: details?.currency ?? "USD", currencyDisplay: "code",
    minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(minor / 100);
  const dateValid = selectedDate !== "" && selectable(selectedDate, today, chosen);
  const endDate = dateValid ? tripEndDate(selectedDate, durationDays) : "";
  const travelPeriod = dateValid ? formatTravelDate(selectedDate) + (endDate && endDate !== selectedDate ? " – " + formatTravelDate(endDate) : "") : "";
  const message = [
    `Hello Aspiration Asia, I would like to enquire about ${title} (${durationDays} days).`,
    `Travel date: ${dateValid ? travelPeriod : "Flexible / to be confirmed"}`,
    `Group size: ${validGroup ? people : "To be confirmed"}`,
    "Please confirm availability and the final price.",
  ].join("\n");
  const email = `mailto:${siteConfig.contact.email.reservations}?subject=${encodeURIComponent(`Trip enquiry: ${title}`)}&body=${encodeURIComponent(message)}`;
  const whatsapp = `${siteConfig.contact.whatsapp.href}?text=${encodeURIComponent(message)}`;

  return (
    <div className={`trip-workspace ${preview ? "[--trip-nav-top:64px]" : "[--trip-nav-top:0px]"}`}>
    <TripSectionNavigation contentRef={contentRef}/>
    <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_260px] xl:grid-cols-[minmax(0,1fr)_280px] 2xl:grid-cols-[minmax(0,1fr)_290px]">
      <div ref={contentRef} className="row-start-2 min-w-0 space-y-5 lg:col-start-1 lg:row-start-1">
        {children}
        {details && <DepartureCalendar departures={departures} durationDays={durationDays} selectedDate={dateValid ? selectedDate : ""} onSelect={chooseDate}/>}
        <PackageCommercialDetails details={details} showPricing={false} showDepartures={false}/>
      </div>
      <aside aria-label="Trip pricing and enquiries" className="row-start-1 min-w-0 lg:sticky lg:top-[calc(var(--trip-nav-top,0px)_+_4.5rem)] lg:col-start-2 lg:max-h-[calc(100dvh_-_var(--trip-nav-top,0px)_-_5rem)] lg:self-start lg:overflow-y-auto">
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="rounded-t-2xl bg-[#12375d] px-4 py-4 text-white">
            <p className="text-xs font-medium uppercase tracking-wide text-sky-200">Trip price</p>
            {price !== null ? (
              <>
                {tier && tier.sale_minor !== null && tier.sale_minor < tier.price_minor && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs"><span className="text-sky-200 line-through">{money(tier.price_minor)}</span><span className="rounded-full bg-blue-200 px-2 py-1 font-semibold text-blue-950">Save {money(tier.price_minor - price)}</span></div>}
                <p className="mt-2 text-2xl font-semibold tracking-tight">{money(price)} <span className="text-xs font-normal text-sky-200">/ person</span></p>
              </>
            ) : <p className="mt-2 text-xl font-semibold">Price on request</p>}
            <div className="mt-3 flex items-center gap-2 text-sm text-sky-100"><Clock size={16}/>{durationDays} days</div>
          </div>
          <div className="space-y-3 p-3.5">
            {!!details?.prices.length && <div className="grid grid-cols-2 gap-2">
              {details.prices.map(p => <button type="button" key={p.min_people} onClick={() => chooseGroup(String(p.min_people))} aria-pressed={tier === p} className={`min-w-0 rounded-lg border p-2 text-left ${tier === p ? "border-sky-600 bg-sky-50" : "border-slate-200 hover:border-slate-400"}`}>
                <span className="block text-xs text-slate-600">{p.min_people === p.max_people ? p.min_people : `${p.min_people}–${p.max_people}`} {p.max_people === 1 ? "traveller" : "travellers"}</span>
                <span className="block break-words text-sm font-semibold text-slate-900">{money(p.sale_minor ?? p.price_minor)}</span>
              </button>)}
            </div>}
            <label className="block text-sm font-medium text-slate-700"><span className="mb-2 flex items-center gap-2"><Users size={16}/> Group size</span>
              <input type="number" min={1} max={1000} step={1} value={groupSize} onChange={e => chooseGroup(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900"/>
            </label>
            {!validGroup && <p role="alert" className="text-xs text-red-700">Enter a group size between 1 and 1,000.</p>}
            {validGroup && price !== null && <div className="flex flex-wrap items-center justify-between gap-1 border-t border-slate-200 pt-3 text-sm"><span className="text-slate-600">Estimated group total</span><strong className="text-slate-900">{money(price * people)}</strong></div>}
            {details && <a href="#trip-departures" className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm text-sky-900 hover:bg-sky-50"><CalendarDays size={18} className="shrink-0"/><span className="min-w-0 break-words">{dateValid ? travelPeriod : "Choose travel date"}</span><span className="text-xs underline">{dateValid ? "Change" : "Select"}</span></a>}
            {preview ? <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Preview only. Enquiry actions are disabled.</p> : <>
              {slug && <ReservationForm key={slug} slug={slug} title={title} date={dateValid?selectedDate:""} people={people} validGroup={validGroup&&(chosen?.remaining==null||people<=chosen.remaining)}/>}
              {chosen?.remaining!=null&&people>chosen.remaining&&<p role="alert" className="text-xs text-red-700">Only {chosen.remaining} seats remain.</p>}
              {!slug && (validGroup ? <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-lg bg-sky-800 px-3 py-2.5 text-sm font-semibold text-white hover:bg-sky-900"><MessageCircle size={18}/> Enquire on WhatsApp</a> : <button disabled className="w-full rounded-lg bg-slate-200 px-3 py-2.5 text-sm text-slate-500">Enter group size to enquire</button>)}
              {!slug && validGroup && <a href={email} className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold text-sky-900 hover:bg-slate-50"><Mail size={17}/> Email enquiry</a>}
            </>}
            <p className="text-xs leading-relaxed text-slate-500">Prices are estimates. Dates and availability are confirmed by our reservations team.</p>
          </div>
        </div>
      </aside>
    </div>
    </div>
  );
}
