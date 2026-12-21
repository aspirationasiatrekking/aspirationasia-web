import { Suspense } from "react";
import HomepageView from "@/components/home/HomepageView";
import { getHomepage } from "@/lib/api/homepage";
import { getPublicNavigation } from "@/lib/api/site-navigation";
import Container from "@/components/ui/Container";

async function HomepageContent() {
  const [config, navigation] = await Promise.all([getHomepage(), getPublicNavigation()]);
  if (!config) return <Container className="py-16"><h1 className="text-3xl font-bold text-primary">Explore Aspiration Asia</h1><p className="mt-4 text-slate-600">Homepage is temporarily unavailable. Please try again shortly.</p></Container>;
  const endsAt = config.promotion.ends_at;
  const visible = endsAt && Date.parse(endsAt) <= Date.now()
    ? {...config, sections: config.sections.map(section => section.key === "promotion" ? {...section, enabled:false} : section)}
    : config;
  return <HomepageView config={visible} navigation={navigation}/>;
}

export default function HomePage() {
  return <main><Suspense fallback={<div className="h-80 animate-pulse bg-slate-100"/>}><HomepageContent/></Suspense></main>;
}
