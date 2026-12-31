"use client";

import { useEffect, useState } from "react";

export function HomepageHeadline({ headline }: { headline: string }) {
  const [weekday, setWeekday] = useState("");
  useEffect(() => {
    function update() {
      setWeekday(new Intl.DateTimeFormat("en", { weekday:"long", timeZone:"Asia/Kathmandu" }).format(new Date()));
    }
    const initial = window.setTimeout(update,0);
    const id = window.setInterval(update,60000);
    return () => { window.clearTimeout(initial); window.clearInterval(id); };
  }, []);
  return <>{headline.replaceAll("{weekday}", weekday || "day")}</>;
}

export function useCountdown(endsAt: string | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!endsAt) return;
    const tick = () => setNow(Date.now());
    const initial = window.setTimeout(tick,0);
    const id = window.setInterval(tick,1000);
    return () => { window.clearTimeout(initial); window.clearInterval(id); };
  }, [endsAt]);
  const end = endsAt ? Date.parse(endsAt) : null;
  const remaining = end === null || now === null ? null : Math.max(0,Math.ceil((end-now)/1000));
  const expired = remaining === 0;
  if (remaining === null || expired) return { expired, label:"" };
  const days = Math.floor(remaining/86400);
  const hours = Math.floor(remaining%86400/3600);
  const minutes = Math.floor(remaining%3600/60);
  const seconds = remaining%60;
  return {expired,label:`${days ? days+"d " : ""}${[hours,minutes,seconds].map(value=>String(value).padStart(2,"0")).join(":")}`};
}
