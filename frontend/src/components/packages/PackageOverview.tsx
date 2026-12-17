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

const FACT_ICONS = {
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
  if (!content) return null;

  return (
    <div className="space-y-8">
      {content.short_description.trim() && (
        <div className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
          <p className="whitespace-pre-line break-words text-base leading-8 text-slate-700">
            {content.short_description}
          </p>
        </div>
      )}

      {content.trip_facts.length > 0 && (
        <div className="grid grid-cols-1 gap-3 rounded-xl bg-sky-50 p-4 sm:grid-cols-2 sm:p-5">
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
                className="flex items-center gap-3 rounded-lg border border-sky-100 bg-white p-4"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-800">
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
        <section
          id="overview"
          className="scroll-mt-28"
        >
          <h2 className="mb-5 text-2xl font-semibold text-slate-900">
            Overview
          </h2>

          <RichTextView content={content.overview} />
        </section>
      )}
    </div>
  );
}