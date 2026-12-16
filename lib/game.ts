// Guesses, results and points, built on the store and the NHL API.
import { HIDE_UNTIL_LOCK, PLAYERS, type PlayerId } from "./config.ts";
import { getGame, getSchedule, isFinal, type GameSnapshot, type ScheduleGame } from "./nhl.ts";
import { KINDS, pointsFor, toFinalResult, windowStatus, type FinalResult, type Guess, type GuessKind, type WindowStatus } from "./rules.ts";
import { getStore } from "./store.ts";

export type GuessMap = Record<string, Guess>; // key: `${player}:${kind}`

export async function getGuesses(gameId: number): Promise<GuessMap> {
  return getStore().hgetall<Guess>(`guesses:${gameId}`);
}

export async function saveGuess(gameId: number, player: PlayerId, kind: GuessKind, guess: Guess) {
  const store = getStore();
  await store.hset(`guesses:${gameId}`, `${player}:${kind}`, guess);
  await store.sadd("games", String(gameId));
}

/** Official result of a finished game. Cached forever once the NHL marks it official (OFF). */
export async function getFinal(gameId: number, snap?: GameSnapshot): Promise<FinalResult | null> {
  const store = getStore();
  const cached = await store.get<FinalResult>(`final:${gameId}`);
  if (cached) return cached;
  const g = snap ?? (await getGame(gameId));
  if (!isFinal(g.state)) return null;
  const r = toFinalResult(g);
  if (g.state === "OFF") await store.set(`final:${gameId}`, r);
  return r;
}

export interface PlayerLine {
  player: PlayerId;
  guesses: Partial<Record<GuessKind, Guess | "hidden">>;
  points: Partial<Record<GuessKind, number>>;
  total: number;
}

export interface GameView {
  snap: GameSnapshot;
  windows: Record<GuessKind, WindowStatus>;
  result: FinalResult | null;
  lines: PlayerLine[];
}

function buildLines(
  guesses: GuessMap,
  windows: Record<GuessKind, WindowStatus> | null,
  result: FinalResult | null,
  viewer: PlayerId | null,
): PlayerLine[] {
  return PLAYERS.map(({ id }) => {
    const line: PlayerLine = { player: id, guesses: {}, points: {}, total: 0 };
    for (const k of KINDS) {
      const g = guesses[`${id}:${k}`];
      if (!g) continue;
      const hidden = HIDE_UNTIL_LOCK && windows && (windows[k] === "open" || windows[k] === "upcoming") && id !== viewer;
      line.guesses[k] = hidden ? "hidden" : g;
      if (result) {
        line.points[k] = pointsFor(k, g, result);
        line.total += line.points[k]!;
      }
    }
    return line;
  });
}

export async function getGameView(gameId: number, viewer: PlayerId | null): Promise<GameView> {
  const snap = await getGame(gameId);
  const windows = Object.fromEntries(KINDS.map((k) => [k, windowStatus(k, snap)])) as Record<GuessKind, WindowStatus>;
  const [guesses, result] = await Promise.all([getGuesses(gameId), getFinal(gameId, snap)]);
  return { snap, windows, result, lines: buildLines(guesses, windows, result, viewer) };
}

export interface ScoredGame {
  game: ScheduleGame | null;
  result: FinalResult;
  lines: PlayerLine[];
}

/** Every finished game that has guesses, with points. */
export async function getScoredGames(schedule?: ScheduleGame[]): Promise<ScoredGame[]> {
  const sched = schedule ?? (await getSchedule());
  const byId = new Map(sched.map((g) => [g.id, g]));
  const ids = (await getStore().smembers("games")).map(Number);
  const out = await Promise.all(
    ids.map(async (id) => {
      const sg = byId.get(id) ?? null;
      if (sg && !isFinal(sg.state)) return null;
      const result = await getFinal(id).catch(() => null);
      if (!result) return null;
      const guesses = await getGuesses(id);
      return { game: sg, result, lines: buildLines(guesses, null, result, null) };
    }),
  );
  return out
    .filter((x): x is ScoredGame => !!x)
    .sort((a, b) => a.result.startTimeUTC.localeCompare(b.result.startTimeUTC));
}
