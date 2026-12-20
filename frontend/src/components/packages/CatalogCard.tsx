import Link from "next/link";
import Image from "next/image";
import { Clock, Mountain } from "lucide-react";
import type { PackageCardData } from "@/types/site-navigation";

export default function CatalogCard({ trip }: { trip: PackageCardData }) {
  const money = (amount: number) => new Intl.NumberFormat("en", {
    style: "currency", currency: trip.currency, maximumFractionDigits: 2,
  }).format(amount / 100);
  return <Link href={`/trips/${encodeURIComponent(trip.slug)}`} className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
    <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
      {trip.cover_id ? <Image unoptimized fill sizes="(max-width: 768px) 50vw, 20vw" src={`/api/packages/${encodeURIComponent(trip.slug)}/gallery/${trip.cover_id}/file`} alt={trip.title} className="object-cover transition group-hover:scale-105"/> :
        <div className="flex h-full items-center justify-center text-slate-400"><Mountain size={40}/></div>}
    </div>
    <div className="flex flex-1 flex-col gap-2 p-3">
      <p className="flex items-center gap-1 text-xs text-slate-500"><Clock size={14}/>{trip.duration_value} days</p>
      <h3 className="flex-1 text-sm font-semibold leading-snug text-slate-900 group-hover:text-blue-800">{trip.title}</h3>
      <div className="border-t border-slate-100 pt-2 text-sm font-semibold text-blue-800">
        {trip.price_minor === null ? "Enquire for price" : <>
          {trip.regular_minor !== null && trip.regular_minor > trip.price_minor && <span className="mr-1 text-xs font-normal text-slate-400 line-through">{money(trip.regular_minor)}</span>}
          <span className="block text-[10px] font-normal text-slate-500">From / person</span>{money(trip.price_minor)}
        </>}
      </div>
    </div>
  </Link>;
}
