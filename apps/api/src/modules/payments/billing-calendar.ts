// Civil billing dates in Montenegro; dates in DATE columns are UTC midnight labels.
export const BILLING_ZONE = "Europe/Podgorica";
export const BILLING_TIME = "18:30";
export const RECURRING_CONSENT_VERSION = "premium-monthly-v1";
export function localDate(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: BILLING_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find(p => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export const dateLabel = (date: string) => new Date(`${date}T00:00:00.000Z`);
export function addDays(date: string, days: number): string {
  const d = dateLabel(date); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
}
export function atBillingTime(date: string): Date {
  const guess = new Date(`${date}T18:30:00Z`);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: BILLING_ZONE, hour: "2-digit", hourCycle: "h23" }).format(guess));
  return new Date(guess.getTime() - (hour - 18) * 3600000);
}
export function nextMonth(date: string, anchor: number): string {
  const d = dateLabel(date); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(anchor, last)); return d.toISOString().slice(0, 10);
}
export const afterBillingTime = (now: Date) => now >= atBillingTime(localDate(now));
