import "server-only";
import type { PackageMapPublic } from "@/types/package-map";

export async function getPublicMap(slug: string): Promise<PackageMapPublic | null> {
  const base = process.env.API_BASE_URL?.replace(/\/+$/, "");
  if (!base) throw new Error("API_BASE_URL is not configured.");
  const response = await fetch(`${base}/packages/${encodeURIComponent(slug)}/map`, {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Unable to load trip map.");
  return await response.json() as PackageMapPublic;
}
