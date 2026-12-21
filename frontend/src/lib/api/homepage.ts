import "server-only";
import type { HomepageConfig } from "@/types/homepage";

export async function getHomepage(): Promise<HomepageConfig | null> {
  try {
    const base = process.env.API_BASE_URL?.replace(/\/+$/, "");
    if (!base) return null;
    const response = await fetch(base + "/homepage", { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
    return response.ok ? await response.json() as HomepageConfig : null;
  } catch {
    return null;
  }
}
