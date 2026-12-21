import { Suspense } from "react";
import { getPublicNavigation } from "@/lib/api/site-navigation";
import HomepageClient from "./HomepageClient";

export const instant = false;

async function Content() {
  const navigation = await getPublicNavigation();
  return <HomepageClient navigation={navigation}/>;
}
export default function Page() {
  return <Suspense fallback={<p className="p-6">Loading homepage editor…</p>}><Content/></Suspense>;
}
