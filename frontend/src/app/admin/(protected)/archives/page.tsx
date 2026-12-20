import { Suspense } from "react";
import AdminPackagesPage from "../packages/PackagesClient";

export const instant = false;

export default function Page() {
  return <Suspense fallback={<p className="p-8 text-sm text-slate-500">Loading archives…</p>}><AdminPackagesPage archived/></Suspense>;
}
