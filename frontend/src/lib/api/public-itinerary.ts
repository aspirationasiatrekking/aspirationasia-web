import "server-only";

import type { ItineraryDayDisplay } from "@/types/package-itinerary";

export async function getPublicItinerary(
  slug: string
): Promise<{ items: ItineraryDayDisplay[] } | null> {
  const baseUrl = process.env.API_BASE_URL;

  if (!baseUrl) {
    throw new Error(
      "API_BASE_URL is not configured."
    );
  }

  const response = await fetch(
    `${baseUrl.replace(/\/+$/, "")}/packages/${encodeURIComponent(slug)}/itinerary`,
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
      "Unable to load package itinerary."
    );
  }

  return (await response.json()) as { items: ItineraryDayDisplay[] };
}