import "server-only";

import type {
  Package,
  PackageDetail,
} from "@/types/package";

async function fetchPackage<T>(
  path: string
): Promise<T | null> {
  const baseUrl = process.env.API_BASE_URL;

  if (!baseUrl) {
    throw new Error("API_BASE_URL is not configured.");
  }

  const response = await fetch(
    `${baseUrl.replace(/\/+$/, "")}${path}`,
    {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    }
  );

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(
      `Failed to fetch package: ${response.status}`
    );
  }

  return (await response.json()) as T;
}

export function getPackage(
  slug: string
): Promise<Package | null> {
  return fetchPackage<Package>(
    `/packages/${encodeURIComponent(slug)}`
  );
}

export function getPackageDetail(
  slug: string
): Promise<PackageDetail | null> {
  return fetchPackage<PackageDetail>(
    `/packages/${encodeURIComponent(slug)}/detail`
  );
}