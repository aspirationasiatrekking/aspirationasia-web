import type { Package } from "@/types/package";

export async function getPackage(
  slug: string
): Promise<Package | null> {
  const baseUrl = process.env.API_BASE_URL;

  if (!baseUrl) {
    throw new Error("API_BASE_URL is not configured.");
  }

  const response = await fetch(
    `${baseUrl}/packages/${encodeURIComponent(slug)}`,
    {
      cache: "no-store",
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

  return (await response.json()) as Package;
}