import { Suspense } from "react";
import Link from "next/link";
import Container from "@/components/ui/Container";
import CatalogCard from "@/components/packages/CatalogCard";
import type { PackageCardData } from "@/types/site-navigation";

type Params = Promise<{ query?: string | string[]; page?: string | string[] }>;
async function Catalog({ searchParams }: { searchParams: Params }) {
  const search = await searchParams;
  const query = typeof search.query === "string" ? search.query.slice(0,200) : "";
  const raw = typeof search.page === "string" ? Number(search.page) : 1;
  const page = Number.isSafeInteger(raw) && raw >= 1 && raw <= 4000 ? raw : 1;
  let data: { items: PackageCardData[]; has_more: boolean } | null = null;
  try {
    const base = process.env.API_BASE_URL?.replace(/\/+$/, "");
    if (base) {
      const params = new URLSearchParams({ query, offset: String((page-1)*24) });
      const response = await fetch(base + "/catalog?" + params, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
      if (response.ok) data = await response.json();
    }
  } catch { /* service error shown below */ }
  const href = (p: number) => "/trips?" + new URLSearchParams({query, page: String(p)});
  return <Container className="py-10">
    <h1 className="mb-5 text-3xl font-bold text-primary">Explore trips</h1>
    <form action="/trips" className="mb-6 flex gap-2">
      <input name="query" aria-label="Search trips" defaultValue={query} maxLength={200} className="min-w-0 flex-1 rounded-lg border border-slate-300 p-3" placeholder="Search by trip name"/>
      <button className="rounded-lg bg-primary px-5 text-sm font-semibold text-white">Search</button>
    </form>
    {!data ? <p>Trips are temporarily unavailable.</p> : data.items.length ? <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">{data.items.map(trip => <CatalogCard key={trip.id} trip={trip}/>)}</div> : <p>No trips found.</p>}
    <div className="mt-7 flex gap-4 text-sm font-semibold text-blue-800">{page > 1 && <Link href={href(page-1)}>Previous</Link>}{data?.has_more && page < 4000 && <Link href={href(page+1)}>Next</Link>}</div>
  </Container>;
}
export default function Page({ searchParams }: {searchParams: Params}) {
  return <Suspense fallback={<Container className="py-10">Loading trips…</Container>}><Catalog searchParams={searchParams}/></Suspense>;
}
