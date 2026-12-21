export type SectionKey = "hero" | "featured" | "promotion" | "trust" | "destinations" | "groups" | "latest" | "arrangement" | "moments" | "inspiration" | "faq" | "affiliations";
export type Section = { key: SectionKey; enabled: boolean; title: string; limit: number };
export type Tile = { title: string; description: string; image: string; href: string };
export type Destination = { group_id: string; title: string; image: string };
export type ReviewRating = { platform: "google" | "facebook" | "tripadvisor"; score: number | null; review_count: number | null; href: string };
export type ReviewSummary = { enabled: boolean; travellers: number | null; countries: number | null; platforms: ReviewRating[] };
export function defaultReviews(): ReviewSummary {
  return { enabled: true, travellers: null, countries: null, platforms: [
    { platform: "google", score: null, review_count: null, href: "" },
    { platform: "facebook", score: null, review_count: null, href: "" },
    { platform: "tripadvisor", score: null, review_count: null, href: "" },
  ] };
}
export type HomepageConfig = {
  sections: Section[];
  hero: { headline: string; description: string; image: string };
  promotion: { title: string; description: string; image: string; button_label: string; href: string; ends_at: string | null };
  trust: Tile[];
  reviews?: ReviewSummary;
  destinations: Destination[];
  arrangement: { title: string; description: string; benefits: string[]; trust_title: string; trust_description: string; image: string };
  moments: Tile[];
  inspiration: Tile[];
  faqs: { question: string; answer: string }[];
  affiliations: Tile[];
};
export type HomepageState = { version: number; published_version: number; published_at: string; config: HomepageConfig; has_unpublished_changes: boolean };
export type HomepageMedia = { id: string; width: number; height: number; size_bytes: number; created_at: string };

export const sectionLabels: Record<SectionKey, string> = {
  hero: "Hero banner", featured: "Featured trips", promotion: "Promotion", trust: "Ratings & trust",
  destinations: "Featured destinations", groups: "Package groups", latest: "Latest trips",
  arrangement: "Travel arrangements", moments: "Traveller moments", inspiration: "Travel inspiration",
  faq: "FAQs", affiliations: "Affiliations",
};

export const staticImages = [
  "/images/hero/homepage-hero.jpg", "/images/about/trekking-team.jpg",
  "/images/destinations/nepal.jfif", "/images/destinations/bhutan.jfif",
  "/images/destinations/tibet.jfif", "/images/destinations/india.jfif",
  "/images/destinations/kailas.jfif", "/images/destinations/china.jfif",
  "/images/trust/facebook.png", "/images/trust/google.png",
  "/images/affiliations/ntb.jpg", "/images/affiliations/taan.png",
  "/images/affiliations/nma.png",
];
export function imageSource(ref: string, admin = false): string {
  if (!ref) return "";
  if (staticImages.includes(ref)) return ref;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref)) return "";
  return `/api/${admin ? "admin/" : ""}homepage/media/${ref}/file`;
}

export function safeHref(value: string): string {
  if (!value || /[\x00-\x20\x7f\\]/.test(value)) return "";
  if (value.startsWith("/") && !value.startsWith("//") && !/%|\.\./.test(value.split("?")[0])) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}
