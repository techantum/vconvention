export const IST_TIME_ZONE = "Asia/Kolkata";
export const INR_CURRENCY = "INR";
export const INDIAN_LOCALE = "en-IN";

/**
 * Returns today's calendar date as YYYY-MM-DD in Indian Standard Time (Asia/Kolkata).
 */
export function todayIsoDateIst(referenceDate: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(referenceDate);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Returns the exact UTC Date corresponding to 00:00:00 IST for the current IST day.
 */
export function startOfTodayIst(referenceDate: Date = new Date()): Date {
  return new Date(`${todayIsoDateIst(referenceDate)}T00:00:00+05:30`);
}

/**
 * Formats an amount in Indian Rupees (INR / ₹) using Indian lakh/crore grouping (en-IN).
 */
export function formatInr(amount: number | string, decimals = 0): string {
  const numeric = typeof amount === "string" ? Number(amount) : amount;
  const safe = Number.isFinite(numeric) ? numeric : 0;
  return new Intl.NumberFormat(INDIAN_LOCALE, {
    style: "currency",
    currency: INR_CURRENCY,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

/**
 * Formats an ISO timestamp in Indian Standard Time (e.g. "08 Dec 2026, 11:55 am IST").
 */
export function formatIstDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const dt = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  const formatted = new Intl.DateTimeFormat(INDIAN_LOCALE, {
    timeZone: IST_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(dt);
  return `${formatted} IST`;
}

/**
 * Formats a YYYY-MM-DD stay date in Indian format (e.g. "18 Dec 2026").
 */
export function formatIstDate(isoDate: string): string {
  const dt = new Date(`${isoDate}T00:00:00+05:30`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return new Intl.DateTimeFormat(INDIAN_LOCALE, {
    timeZone: IST_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(dt);
}

/**
 * Formats a check-in / check-out date range in Indian format (e.g. "18 Dec – 20 Dec 2026").
 */
export function formatIstDateRange(checkIn: string, checkOut: string): string {
  const inDt = new Date(`${checkIn}T00:00:00+05:30`);
  const outDt = new Date(`${checkOut}T00:00:00+05:30`);
  if (Number.isNaN(inDt.getTime()) || Number.isNaN(outDt.getTime())) {
    return `${checkIn} – ${checkOut}`;
  }
  const shortFmt = new Intl.DateTimeFormat(INDIAN_LOCALE, {
    timeZone: IST_TIME_ZONE,
    day: "2-digit",
    month: "short",
  });
  const yearFmt = new Intl.DateTimeFormat(INDIAN_LOCALE, {
    timeZone: IST_TIME_ZONE,
    year: "numeric",
  });
  return `${shortFmt.format(inDt)} – ${shortFmt.format(outDt)} ${yearFmt.format(outDt)}`;
}
