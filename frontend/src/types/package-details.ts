export const CURRENCIES = ["USD", "NPR", "EUR", "GBP", "AUD", "CAD", "INR"] as const;
export type Currency = typeof CURRENCIES[number];
export type DepartureStatus = "available" | "guaranteed" | "sold_out" | "cancelled";
export type PriceTier = { min_people: number; max_people: number; price_minor: number; sale_minor: number | null };
export type Departure = { start_date: string; status: DepartureStatus; note: string; remaining?: number | null };
export type FAQ = { question: string; answer: string };
export type PackageDetails = {
  currency: Currency;
  prices: PriceTier[];
  departures: Departure[];
  booking_notes: string;
  faqs: FAQ[];
};
export type PackageDetailsAdmin = PackageDetails & { version: number; package_id: string; updated_at: string | null };
