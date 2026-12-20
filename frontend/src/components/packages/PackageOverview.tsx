import type { JSONContent } from "@tiptap/core";

import {
  Globe,
  MapPin,
  Mountain,
  Gauge,
  Bed,
  Utensils,
  Route,
  Sun,
  CalendarDays,
  Clock,
  Footprints,
  Users,
  Plane,
  Backpack,
  Compass,
  Wallet,
  ShieldCheck,
  Info,
  Camera,
  Tent,
} from "lucide-react";

import type { PublicPackageContent } from "@/types/package";

import RichTextView from "./RichTextView";

export const FACT_ICONS = {
  globe: Globe,
  "map-pin": MapPin,
  mountain: Mountain,
  gauge: Gauge,
  bed: Bed,
  utensils: Utensils,
  route: Route,
  sun: Sun,
  "calendar-days": CalendarDays,
  clock: Clock,
  footprints: Footprints,
  users: Users,
  plane: Plane,
  backpack: Backpack,
  compass: Compass,
  wallet: Wallet,
  "shield-check": ShieldCheck,
  info: Info,
  camera: Camera,
  tent: Tent,
};

function hasText(node: JSONContent): boolean {
  if (node.text?.trim()) {
    return true;
  }

  return node.content?.some(hasText) ?? false;
}

export default function PackageOverview({
  content,
}: {
  content: PublicPackageContent | null;
}) {
  if (!content || (!content.short_description.trim() && !content.trip_facts.length && !hasText(content.overview))) return null;

  return (
    <section id="overview" className="space-y-5 rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-6">
      <h2 className="text-xl font-semibold tracking-tight text-blue-950 sm:text-2xl">Overview</h2>
      {content.short_description.trim() && (
        <div className="rounded-xl border border-blue-100 bg-white p-4 sm:p-5">
          <p className="whitespace-pre-line break-words text-base leading-8 text-slate-700">
            {content.short_description}
          </p>
        </div>
      )}

      {content.trip_facts.length > 0 && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {content.trip_facts.map((fact, index) => {
            const Icon = Object.hasOwn(
              FACT_ICONS,
              fact.icon
            )
              ? FACT_ICONS[
                  fact.icon as keyof typeof FACT_ICONS
                ]
              : Info;

            return (
              <div
                key={index}
                className="flex items-center gap-3 rounded-lg border border-blue-100 bg-white p-3"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-800">
                  <Icon size={20} strokeWidth={1.7} />
                </span>

                <dl className="min-w-0">
                  <dt className="break-words text-xs uppercase tracking-wider text-slate-500">
                    {fact.label}
                  </dt>

                  <dd className="mt-1 break-words text-sm font-semibold text-slate-900">
                    {fact.value}
                  </dd>
                </dl>
              </div>
            );
          })}
        </div>
      )}

      {hasText(content.overview) && (
        <div className="rounded-xl border border-blue-100 bg-white p-4 sm:p-5">
          <RichTextView content={content.overview} />
        </div>
      )}
    </section>
  );
}