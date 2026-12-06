const TZ = "Asia/Manila";

const pesoFmt = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 2 });
const pesoShort = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });

export function peso(n: number | null | undefined, short = false): string {
  const v = typeof n === "number" && Number.isFinite(n) ? n : 0;
  return short ? pesoShort.format(v) : pesoFmt.format(v);
}

type DateLike = Date | string | null | undefined;

function toDate(d: DateLike): Date | null {
  if (!d) return null;
  const x = d instanceof Date ? d : new Date(d);
  return Number.isNaN(x.getTime()) ? null : x;
}

export function fmtDate(d: DateLike): string {
  const x = toDate(d);
  return x ? new Intl.DateTimeFormat("en-PH", { timeZone: TZ, month: "short", day: "numeric", year: "numeric" }).format(x) : "—";
}

export function fmtDateTime(d: DateLike): string {
  const x = toDate(d);
  return x
    ? new Intl.DateTimeFormat("en-PH", {
        timeZone: TZ,
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(x)
    : "—";
}

export function fmtShortDay(d: DateLike): string {
  const x = toDate(d);
  return x ? new Intl.DateTimeFormat("en-PH", { timeZone: TZ, month: "short", day: "numeric" }).format(x) : "";
}

export function relTime(d: DateLike): string {
  const x = toDate(d);
  if (!x) return "—";
  const diff = (Date.now() - x.getTime()) / 1000;
  const abs = Math.abs(diff);
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "second"],
    [3600, "minute"],
    [86400, "hour"],
    [604800, "day"],
    [2629800, "week"],
    [31557600, "month"],
    [Infinity, "year"],
  ];
  const div: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2629800, year: 31557600 };
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  for (const [limit, unit] of units) {
    if (abs < limit) return rtf.format(-Math.round(diff / div[unit]!), unit);
  }
  return fmtDate(x);
}

/** Today's date in Manila as YYYY-MM-DD. */
export function manilaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isYmd(v: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime());
}
