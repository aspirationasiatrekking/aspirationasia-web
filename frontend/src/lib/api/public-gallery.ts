import "server-only";

import type {
  PublicGallery,
} from "@/types/package-gallery";

export async function getPublicGallery(
  slug: string
): Promise<PublicGallery | null> {
  const baseUrl = process.env.API_BASE_URL;

  if (!baseUrl) {
    throw new Error(
      "API_BASE_URL is not configured."
    );
  }

  const response = await fetch(
    `${baseUrl.replace(/\/+$/, "")}/packages/${encodeURIComponent(slug)}/gallery`,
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
      "Unable to load package gallery."
    );
  }

  return (await response.json()) as PublicGallery;
}