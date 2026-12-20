import { Suspense } from "react";
import AdminPackagesPage from "./PackagesClient";

export const instant = false;

export default function Page() {
  return <Suspense fallback={<p className="p-8 text-sm text-slate-500">Loading packages…</p>}><AdminPackagesPage/></Suspense>;
}
