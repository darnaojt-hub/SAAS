import { addDays, isYmd, manilaToday } from "@/lib/format";
import { str, type SearchParams } from "@/lib/utils";

export type DateRange = { key: string; from: string; to: string; label: string };

export const RANGE_OPTIONS = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "month", label: "This month" },
  { key: "custom", label: "Custom" },
] as const;

/** Inclusive Manila-date range from ?range=…&from=…&to=… (defaults to last 30 days). */
export function parseRange(sp: SearchParams, fallback = "30d"): DateRange {
  const today = manilaToday();
  const key = str(sp.range) || fallback;
  switch (key) {
    case "today":
      return { key, from: today, to: today, label: "Today" };
    case "7d":
      return { key, from: addDays(today, -6), to: today, label: "Last 7 days" };
    case "90d":
      return { key, from: addDays(today, -89), to: today, label: "Last 90 days" };
    case "month":
      return { key, from: `${today.slice(0, 8)}01`, to: today, label: "This month" };
    case "custom": {
      let from = str(sp.from);
      let to = str(sp.to);
      if (!isYmd(from)) from = addDays(today, -29);
      if (!isYmd(to)) to = today;
      if (from > to) [from, to] = [to, from];
      // cap to ~2 years to keep queries bounded
      if (addDays(from, 731) < to) from = addDays(to, -731);
      return { key, from, to, label: `${from} → ${to}` };
    }
    default:
      return { key: "30d", from: addDays(today, -29), to: today, label: "Last 30 days" };
  }
}
