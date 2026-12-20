import "server-only";
import type { PackageInclusions } from "@/types/package-inclusions";

export async function getPublicInclusions(slug: string): Promise<PackageInclusions | null> {
  const base = process.env.API_BASE_URL?.replace(/\/+$/, "");
  if (!base) throw new Error("API_BASE_URL is not configured.");
  const response = await fetch(`${base}/packages/${encodeURIComponent(slug)}/inclusions`, {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Unable to load inclusions.");
  return await response.json() as PackageInclusions;
}
