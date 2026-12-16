// Past seasons of the family game. Add a row each year (or send the numbers to Claude).
import type { PlayerId } from "./config.ts";

export interface PastSeason {
  season: string; // e.g. "2025-26"
  points: Record<PlayerId, number>;
  note?: string;
}

/** Finished seasons, newest first. The current season comes from the app automatically. */
export const PAST_SEASONS: PastSeason[] = [];
