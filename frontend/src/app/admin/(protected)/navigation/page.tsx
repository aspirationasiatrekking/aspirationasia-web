import { Suspense } from "react";
import NavigationClient from "./NavigationClient";


export const instant = false;
type Params = Promise<{ package?: string | string[] }>;

async function Content({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  return <NavigationClient initialPackageId={typeof params.package === "string" ? params.package : ""}/>;
}

export default function Page({ searchParams }: { searchParams: Params }) {
  return <Suspense fallback={<p className="p-6">Loading navigation…</p>}><Content searchParams={searchParams}/></Suspense>;
}
