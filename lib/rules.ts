// Pure game rules: when guess windows open and lock, and how points are scored.
import { OT_GRACE_SECONDS, PLAYERS, POINTS, type PlayerId } from "./config.ts";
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
export interface Skip {
  skipped: true;
  skippedBy: string;
}
export type Guess = (ScoreGuess | ScorerGuess | Skip) & { at: string; enteredBy?: string };
export const isSkip = (g: Guess | undefined): g is Skip & { at: string } => !!g && "skipped" in g;

export const TIE_MESSAGE = "Hockey games can't end in a tie. Pick a winner.";
export const isTie = (g: { leafs: number; opp: number }) => g.leafs === g.opp;

/* ---------- Turn order ---------- */

/** Always Lucas, Connie, Marc (youngest to oldest), starting from this game's first guesser. */
export function turnOrder(starter: PlayerId): PlayerId[] {
  const ids = PLAYERS.map((p) => p.id) as PlayerId[];
  const i = Math.max(0, ids.indexOf(starter));
  return [...ids.slice(i), ...ids.slice(0, i)];
}

/** Who starts a game, rotating one place per game from a known anchor game. */
export function starterFor(gameIndex: number, anchorIndex: number, anchorPlayer: PlayerId): PlayerId {
  const ids = PLAYERS.map((p) => p.id) as PlayerId[];
  const n = ids.length;
  const shift = (((gameIndex - anchorIndex) % n) + n) % n;
  return ids[(ids.indexOf(anchorPlayer) + shift) % n];
}

type KindGuesses = Partial<Record<PlayerId, Guess>>;

/** Whose turn it is for one round, or null once everyone has guessed or skipped. */
export function whoseTurn(order: PlayerId[], round: KindGuesses): PlayerId | null {
  return order.find((p) => !round[p]) ?? null;
}

export function sameGuess(kind: GuessKind, a: Guess, b: Guess): boolean {
  if (isSkip(a) || isSkip(b)) return false;
  if (kind === "ot") return (a as ScorerGuess).playerId === (b as ScorerGuess).playerId;
  return (a as ScoreGuess).leafs === (b as ScoreGuess).leafs && (a as ScoreGuess).opp === (b as ScoreGuess).opp;
}

/** Why a player can't submit this guess right now, or null if they can. */
export function turnProblem(
  kind: GuessKind,
  player: PlayerId,
  guess: Guess,
  order: PlayerId[],
  round: KindGuesses,
): string | null {
  const pos = order.indexOf(player);
  const waitingOn = order.slice(0, pos).find((p) => !round[p]);
  if (waitingOn) return `Wait for your turn. ${name(waitingOn)} guesses first.`;
  if (round[player] && order.slice(pos + 1).some((p) => round[p]))
    return "You can't change your guess after the next person has gone.";
  const dup = order.find((p) => p !== player && round[p] && sameGuess(kind, round[p]!, guess));
  if (dup) return kind === "ot" ? `${name(dup)} already picked that player.` : `${name(dup)} already took that score.`;
  return null;
}

const name = (id: PlayerId) => PLAYERS.find((p) => p.id === id)?.name ?? id;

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
  if (!guess || isSkip(guess)) return 0;
  if (kind === "ot") {
    if (r.lastPeriodType !== "OT" || r.otScorerId == null) return 0;
    return (guess as ScorerGuess).playerId === r.otScorerId ? POINTS.ot : 0;
  }
  const s = guess as ScoreGuess;
  return s.leafs === r.leafsScore && s.opp === r.oppScore ? POINTS[kind] : 0;
}
