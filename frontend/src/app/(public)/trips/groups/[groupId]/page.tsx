import { Suspense } from "react";
import { notFound } from "next/navigation";
import Container from "@/components/ui/Container";
import CatalogCard from "@/components/packages/CatalogCard";
import { getPublicNavigation } from "@/lib/api/site-navigation";

async function GroupContent({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const data = await getPublicNavigation();
  if (!data) return <Container className="py-12"><p>Trips are temporarily unavailable.</p></Container>;
  const group = data.groups.find(g => g.id === groupId);
  if (!group) notFound();
  const sections = group.subgroups.length ? group.subgroups : [{ id: group.id, label: group.label, package_ids: group.package_ids }];
  return <Container className="py-10">
    <h1 className="mb-8 text-3xl font-bold text-primary">{group.label}</h1>
    {sections.map(section => {
      const trips = section.package_ids.map(id => data.packages[id]).filter(Boolean);
      return <section id={section.id} className="mb-8 scroll-mt-20" key={section.id}>
        {group.subgroups.length > 0 && <h2 className="mb-4 text-xl font-semibold">{section.label}</h2>}
        {trips.length ? <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">{trips.map(trip => <CatalogCard key={trip.id} trip={trip}/>)}</div> : <p className="text-sm text-slate-500">No published trips available yet.</p>}
      </section>;
    })}
  </Container>;
}
export default function Page({ params }: { params: Promise<{ groupId: string }> }) {
  return <Suspense fallback={<Container className="py-10">Loading trips…</Container>}><GroupContent params={params}/></Suspense>;
}
