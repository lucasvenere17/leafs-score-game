// Pure game rules: when guess windows open and lock, and how points are scored.
import { OT_GRACE_SECONDS, POINTS } from "./config.ts";
import { isFinal, isLive, isPregame, leafs, opponent, type GameSnapshot } from "./nhl.ts";

export type GuessKind = "pre" | "int2" | "ot";
export const KINDS: GuessKind[] = ["pre", "int2", "ot"];

export const KIND_LABEL: Record<GuessKind, string> = {
  pre: "Pre-game final score",
  int2: "2nd intermission final score",
  ot: "Overtime goal scorer",
};

/** upcoming: not open yet. open: accepting guesses. locked: closed, guesses revealed. na: won't happen this game. */
export type WindowStatus = "upcoming" | "open" | "locked" | "na";

export interface ScoreGuess {
  leafs: number;
  opp: number;
}
export interface ScorerGuess {
  playerId: number;
  playerName: string;
  teamAbbrev: string;
}
export type Guess = (ScoreGuess | ScorerGuess) & { at: string; enteredBy?: string };

const OT_LENGTH = 300; // regular-season OT is 5:00

export function otGoal(g: GameSnapshot) {
  return g.goals.find((x) => x.periodType === "OT") ?? null;
}

type Snap = Pick<
  GameSnapshot,
  "state" | "period" | "periodType" | "inIntermission" | "secondsRemaining" | "home" | "away" | "leafsHome" | "goals" | "lastPeriodType"
>;

export function windowStatus(kind: GuessKind, g: Snap): WindowStatus {
  const live = isLive(g.state);
  const final = isFinal(g.state);
  if (kind === "pre") return isPregame(g.state) ? "open" : "locked";

  if (kind === "int2") {
    if (isPregame(g.state)) return "upcoming";
    if (live && g.period === 2 && g.inIntermission) return "open";
    if (live && (g.period < 2 || (g.period === 2 && g.periodType === "REG"))) return "upcoming";
    return "locked";
  }

  // Overtime scorer
  const tied = (g.home.score ?? 0) === (g.away.score ?? 0);
  if (final) {
    const lp = g.lastPeriodType ?? (g.goals.some((x) => x.periodType === "OT") ? "OT" : null);
    return lp === "OT" || lp === "SO" ? "locked" : "na";
  }
  if (!live) return "upcoming";
  if (g.periodType === "REG" && g.period < 3) return "upcoming";
  if (g.periodType === "REG" && g.period === 3) {
    if (g.inIntermission || (g.secondsRemaining === 0 && tied)) return tied ? "open" : "na";
    return "upcoming";
  }
  if (g.periodType === "OT") {
    const scored = g.goals.some((x) => x.periodType === "OT");
    if (!scored && (g.inIntermission || g.secondsRemaining >= OT_LENGTH - OT_GRACE_SECONDS)) return "open";
    return "locked";
  }
  return "locked"; // shootout
}

export interface FinalResult {
  gameId: number;
  startTimeUTC: string;
  leafsScore: number;
  oppScore: number;
  oppAbbrev: string;
  leafsHome: boolean;
  lastPeriodType: string; // REG | OT | SO
  otScorerId: number | null;
  otScorerName: string | null;
}

export function toFinalResult(g: GameSnapshot): FinalResult {
  const goal = otGoal(g);
  return {
    gameId: g.id,
    startTimeUTC: g.startTimeUTC,
    leafsScore: leafs(g).score ?? 0,
    oppScore: opponent(g).score ?? 0,
    oppAbbrev: opponent(g).abbrev,
    leafsHome: g.leafsHome,
    lastPeriodType: g.lastPeriodType ?? (goal ? "OT" : "REG"),
    otScorerId: goal?.playerId ?? null,
    otScorerName: goal?.name ?? null,
  };
}

/** Points one guess earns against the official final (shootout winner's goal included). */
export function pointsFor(kind: GuessKind, guess: Guess | undefined, r: FinalResult): number {
  if (!guess) return 0;
  if (kind === "ot") {
    if (r.lastPeriodType !== "OT" || r.otScorerId == null) return 0;
    return (guess as ScorerGuess).playerId === r.otScorerId ? POINTS.ot : 0;
  }
  const s = guess as ScoreGuess;
  return s.leafs === r.leafsScore && s.opp === r.oppScore ? POINTS[kind] : 0;
}
