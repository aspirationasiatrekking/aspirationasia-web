export function getCurrentWeekday(): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone: "Asia/Kathmandu",
  }).format(new Date());
}