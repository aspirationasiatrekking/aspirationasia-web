import "server-only";
import type { PackageDetails } from "@/types/package-details";

export async function getPublicDetails(slug: string): Promise<PackageDetails | null> {
  const base = process.env.API_BASE_URL?.replace(/\/+$/, "");
  if (!base) throw new Error("API_BASE_URL is not configured.");
  const response = await fetch(`${base}/packages/${encodeURIComponent(slug)}/details`, {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Unable to load package details.");
  return await response.json() as PackageDetails;
}
