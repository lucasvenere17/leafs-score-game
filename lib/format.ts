import { TIME_ZONE } from "./config.ts";

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, ...opts });

export const fmtDate = (iso: string) => fmt({ weekday: "short", month: "short", day: "numeric" }).format(new Date(iso));
export const fmtTime = (iso: string) => fmt({ hour: "numeric", minute: "2-digit" }).format(new Date(iso));
export const fmtMonth = (iso: string) => fmt({ month: "long", year: "numeric" }).format(new Date(iso));
export const fmtDateTime = (iso: string) => `${fmtDate(iso)}, ${fmtTime(iso)}`;
export const isToday = (iso: string, now = new Date()) => localDay(iso) === localDay(now.toISOString());
export const localDay = (iso: string) => fmt({ year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

export function periodLabel(period: number, periodType: string) {
  if (periodType === "OT") return "OT";
  if (periodType === "SO") return "SO";
  return ["", "1st", "2nd", "3rd"][period] ?? `P${period}`;
}
