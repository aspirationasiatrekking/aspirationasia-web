import type { Departure } from "@/types/package-details";

export function kathmanduDate(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function monthIndex(date: string): number {
  return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
}

export function monthKey(index: number): string {
  return `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, "0")}`;
}

export function monthCells(index: number): (string | null)[] {
  const year = Math.floor(index / 12);
  const month = index % 12;
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return [...Array<null>(first).fill(null), ...Array.from({ length: count }, (_, i) => `${monthKey(index)}-${String(i + 1).padStart(2, "0")}`)];
}

export function selectable(date: string, today: string, departure?: Departure): boolean {
  return !!today && date >= today && departure?.status !== "sold_out" && departure?.status !== "cancelled";
}

export function formatTravelDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));
}

export function tripEndDate(start: string, durationDays: number): string {
  if (!start || !Number.isInteger(durationDays) || durationDays < 1 || durationDays > 365) return "";
  const date = new Date(start + "T00:00:00Z");
  if (!Number.isFinite(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + durationDays - 1);
  const end = date.toISOString().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(end) ? end : "";
}

export function isWithinTrip(date: string, start: string, durationDays: number): boolean {
  const end = tripEndDate(start, durationDays);
  return !!end && date >= start && date <= end;
}
