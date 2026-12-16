// When is the next Real Kyper & Bourne? Weekdays, Toronto time.
import { MEDIA, TIME_ZONE } from "./config.ts";

function parts(t: number) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    hourCycle: "h23",
    weekday: "short",
    timeZoneName: "shortOffset",
  }).formatToParts(new Date(t));
  const get = (k: string) => f.find((p) => p.type === k)?.value ?? "";
  const off = get("timeZoneName").match(/GMT([+-]\d+)?(?::(\d+))?/);
  const offsetMin = off?.[1] ? Number(off[1]) * 60 + Math.sign(Number(off[1])) * Number(off[2] ?? 0) : 0;
  return {
    y: Number(get("year")),
    m: Number(get("month")),
    d: Number(get("day")),
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday")),
    offsetMin,
  };
}

/** UTC ms for y-m-d hh:00 in Toronto. */
function torontoTime(y: number, m: number, d: number, h: number) {
  const guess = Date.UTC(y, m - 1, d, h);
  return guess - parts(guess).offsetMin * 60_000;
}

export function kyperBourneStatus(now = Date.now()): { live: boolean; start: number; end: number } {
  const { days, startHour, endHour } = MEDIA.kyperBourne;
  for (let k = 0; k < 8; k++) {
    const p = parts(now + k * 864e5);
    if (!days.includes(p.weekday)) continue;
    const start = torontoTime(p.y, p.m, p.d, startHour);
    const end = torontoTime(p.y, p.m, p.d, endHour);
    if (now < end) return { live: now >= start, start, end };
  }
  return { live: false, start: now, end: now };
}
