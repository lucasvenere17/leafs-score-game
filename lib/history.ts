// Points from the 2026-27 season before the app existed (from the family group chat).
// `game` is the Leafs' regular-season game number (1 = season opener).
import type { PlayerId } from "./config.ts";
import type { GuessKind } from "./rules.ts";

export interface HistoryPoint {
  game: number;
  player: PlayerId;
  kind: GuessKind;
  pts: number;
  note: string;
}

export const HISTORY_SEASON = 20262027;

export const HISTORY: HistoryPoint[] = [
  { game: 1, player: "lucas", kind: "int2", pts: 1, note: "3-2 MTL" },
  { game: 4, player: "connie", kind: "int2", pts: 1, note: "5-4 OT" },
  { game: 4, player: "connie", kind: "ot", pts: 1, note: "Matthews" },
  { game: 5, player: "marc", kind: "pre", pts: 3, note: "4-3 VGK" },
  { game: 10, player: "connie", kind: "int2", pts: 1, note: "3-1 Leafs" },
  { game: 11, player: "lucas", kind: "int2", pts: 1, note: "6-2 Leafs" },
  { game: 12, player: "lucas", kind: "pre", pts: 3, note: "" },
  { game: 12, player: "connie", kind: "int2", pts: 1, note: "" },
  { game: 15, player: "connie", kind: "int2", pts: 1, note: "" },
  { game: 17, player: "marc", kind: "int2", pts: 1, note: "" },
  { game: 25, player: "marc", kind: "int2", pts: 1, note: "" },
  { game: 29, player: "lucas", kind: "pre", pts: 3, note: "" },
  { game: 31, player: "connie", kind: "pre", pts: 3, note: "" },
  { game: 32, player: "marc", kind: "int2", pts: 1, note: "" },
  { game: 33, player: "marc", kind: "pre", pts: 3, note: "" },
  { game: 33, player: "connie", kind: "int2", pts: 1, note: "" },
  { game: 34, player: "lucas", kind: "pre", pts: 3, note: "" },
  { game: 35, player: "lucas", kind: "int2", pts: 1, note: "" },
];

/** Last game number covered by HISTORY; games after it are tracked in the app. */
export const HISTORY_THROUGH = 35;
