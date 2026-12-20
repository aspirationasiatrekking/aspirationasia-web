import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Container from "@/components/ui/Container";
import CatalogCard from "@/components/packages/CatalogCard";
import { getPublicNavigation } from "@/lib/api/site-navigation";
import type { PackageCardData } from "@/types/site-navigation";

function Grid({ trips }: { trips: PackageCardData[] }) {
  return <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{trips.map(trip => <CatalogCard key={trip.id} trip={trip}/>)}</div>;
}

export default async function ManagedTrips({ section }: { section: "featured" | "groups" | "latest" }) {
  const data = await getPublicNavigation();
  if (!data) return section === "featured" ? <Container className="py-6"><p className="text-sm text-slate-500">Trips are temporarily unavailable.</p></Container> : null;
  const cards = (ids: string[]) => ids.map(id => data.packages[id]).filter(Boolean);
  if (section === "groups") return <Container className="py-6">
    <div className="space-y-8">
      {data.groups.map(group => {
        const trips = cards([...group.package_ids, ...group.subgroups.flatMap(s => s.package_ids)]).slice(0,6);
        if (!trips.length) return null;
        return <section key={group.id}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-primary sm:text-2xl">{group.label}</h2>
            <Link href={`/trips/groups/${group.id}`} className="flex items-center gap-2 text-xs font-semibold text-blue-800">View all <ArrowRight size={16}/></Link>
          </div>
          <Grid trips={trips}/>
        </section>;
      })}
    </div>
  </Container>;
  const trips = cards(section === "featured" ? data.featured_ids : data.latest_ids).slice(0,6);
  if (section === "featured" && !trips.length) return null;
  return <section className="bg-white py-6"><Container>
    <div className="mb-4 flex items-center justify-between">
      <h2 className="text-xl font-bold text-primary sm:text-2xl">{section === "featured" ? "Featured trips" : "Latest trips"}</h2>
      <Link href="/trips" className="flex items-center gap-2 text-xs font-semibold text-blue-800">Explore trips <ArrowRight size={16}/></Link>
    </div>
    {trips.length ? <Grid trips={trips}/> : <p className="py-5 text-sm text-slate-500">No published trips yet.</p>}
  </Container></section>;
}
