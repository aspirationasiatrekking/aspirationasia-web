import "server-only";
import { cache } from "react";
import type { PublicNavigation } from "@/types/site-navigation";

export const getPublicNavigation = cache(async (): Promise<PublicNavigation | null> => {
  try {
    const base = process.env.API_BASE_URL?.replace(/\/+$/, "");
    if (!base) return null;
    const response = await fetch(base + "/navigation", {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return null;
    return await response.json() as PublicNavigation;
  } catch {
    return null;
  }
});
