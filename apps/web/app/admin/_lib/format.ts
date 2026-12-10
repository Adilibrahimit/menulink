// Admin number/date formatting. DESIGN.md §3: admin numbers use Latin digits
// (tabular in tables); dates are Gregorian in Riyadh time. Plain "ar-SA" would
// switch to the Hijri calendar on some engines, so the locale pins both.
const DATE_LOCALE = "ar-SA-u-ca-gregory-nu-latn";
const TZ = "Asia/Riyadh";

export const sar = (n: number | string | null | undefined) =>
  `${Number(n ?? 0).toLocaleString("en-US", { maximumFractionDigits: 2 })} ر.س`;

export const num = (n: number | null | undefined) => Number(n ?? 0).toLocaleString("en-US");

export const dateAr = (v: string | Date) =>
  new Date(v).toLocaleDateString(DATE_LOCALE, { timeZone: TZ, day: "numeric", month: "long", year: "numeric" });

export const dateTimeAr = (v: string | Date) =>
  new Date(v).toLocaleString(DATE_LOCALE, {
    timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });

/** Today's calendar date in Riyadh as YYYY-MM-DD. */
export const riyadhDay = (d: Date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

/** Riyadh midnight (UTC+3, no DST) of a YYYY-MM-DD day, as an ISO timestamp. */
export const riyadhMidnightISO = (day: string) => new Date(`${day}T00:00:00+03:00`).toISOString();
