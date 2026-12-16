import { isFinal, isLive, type ScheduleGame } from "./nhl.ts";

/** The game the home page should show: live now, just finished, or next up. */
export function pickFeaturedGame(games: ScheduleGame[], now = Date.now()): ScheduleGame | null {
  const live = games.find((g) => isLive(g.state));
  if (live) return live;
  const upcoming = games.filter((g) => !isFinal(g.state)).sort((a, b) => a.startTimeUTC.localeCompare(b.startTimeUTC));
  const next = upcoming[0] ?? null;
  const finished = games.filter((g) => isFinal(g.state)).sort((a, b) => b.startTimeUTC.localeCompare(a.startTimeUTC));
  const last = finished[0];
  // Keep showing last night's result until the morning after (about 14h after puck drop).
  if (last && now - Date.parse(last.startTimeUTC) < 14 * 3600_000) {
    if (!next || Date.parse(next.startTimeUTC) - now > 3 * 3600_000) return last;
  }
  return next ?? last ?? null;
}
