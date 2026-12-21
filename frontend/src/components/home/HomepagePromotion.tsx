"use client";

import Image from "next/image";
import Link from "next/link";
import Container from "@/components/ui/Container";
import { imageSource, safeHref, type HomepageConfig } from "@/types/homepage";
import { useCountdown } from "./HomepageClock";

export default function HomepagePromotion({ config, admin }: {config:HomepageConfig["promotion"];admin:boolean}) {
  const countdown = useCountdown(config.ends_at);
  if (countdown.expired && !admin) return null;
  const href = safeHref(config.href);
  return <Container className="py-6">
    <div className="relative isolate overflow-hidden rounded-2xl bg-blue-950 text-white">
      {config.image && <><Image src={imageSource(config.image,admin)} alt="" fill unoptimized={imageSource(config.image,admin).startsWith("/api/")} sizes="100vw" className="object-cover"/><div className="absolute inset-0 bg-slate-950/65"/></>}
      <div className="relative flex flex-wrap items-center justify-between gap-4 p-6 lg:p-9">
        <div>
          <h2 className="text-2xl font-bold">{config.title}</h2>
          {config.description && <p className="mt-2 max-w-xl text-sm text-white/90">{config.description}</p>}
          {countdown.label && <p className="mt-4 font-mono text-lg font-semibold tabular-nums">Ends in {countdown.label}</p>}
          {countdown.expired && admin && <p className="mt-2 text-sm text-amber-200">Expired — hidden on the public website.</p>}
        </div>
        {href && <Link href={href} className="rounded-lg bg-white px-5 py-3 text-sm font-semibold text-blue-900">{config.button_label}</Link>}
      </div>
    </div>
  </Container>;
}
