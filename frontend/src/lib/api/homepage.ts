import "server-only";
import type { HomepageConfig } from "@/types/homepage";

export async function getHomepage(): Promise<HomepageConfig | null> {
  try {
    const base = process.env.API_BASE_URL?.replace(/\/+$/, "");

    if (!base) return null;

    const response = await fetch(base + "/homepage", {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) return null;

    const config = (await response.json()) as HomepageConfig;
    const endsAt = config.promotion.ends_at;

    if (endsAt && Date.parse(endsAt) <= Date.now()) {
      return {
        ...config,
        sections: config.sections.map((section) =>
          section.key === "promotion"
            ? { ...section, enabled: false }
            : section
        ),
      };
    }

    return config;
  } catch {
    return null;
  }
}