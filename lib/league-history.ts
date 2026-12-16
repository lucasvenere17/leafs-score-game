// Past seasons of the family game. Add a row each year (or send the numbers to Claude).
import type { PlayerId } from "./config.ts";

export interface PastSeason {
  season: string; // e.g. "2025-26"
  champion: PlayerId[];
  /** Final points, when known. */
  points?: Partial<Record<PlayerId, number>>;
  note?: string;
}

/** Finished seasons, newest first. The current season comes from the app automatically. */
export const PAST_SEASONS: PastSeason[] = [
  { season: "2025-26", champion: ["connie"], note: "Old scoring system" },
  { season: "2024-25", champion: ["marc"], points: { marc: 24, connie: 22, lucas: 21 } },
  { season: "2023-24", champion: ["connie"], points: { connie: 24, marc: 21, lucas: 19 } },
  { season: "2022-23", champion: ["lucas"], note: "Scores not recorded" },
  { season: "2021-22", champion: ["lucas"], note: "Scores not recorded" },
];
