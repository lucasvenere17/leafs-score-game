// Guesses, results and points, built on the store and the NHL API.
import { HIDE_UNTIL_LOCK, PLAYERS, ROTATION_ANCHOR, TEAM, type PlayerId } from "./config.ts";
import { getGame, getRecords, getSchedule, getTeamRoster, isFinal, type GameSnapshot, type RosterPlayer, type ScheduleGame } from "./nhl.ts";
import { KINDS, pointsFor, starterFor, toFinalResult, turnOrder, whoseTurn, windowStatus, type FinalResult, type Guess, type GuessKind, type WindowStatus } from "./rules.ts";
import { getStore } from "./store.ts";
import { getLineup, type Lineup } from "./lineup.ts";
import { HISTORY, HISTORY_SEASON, HISTORY_THROUGH } from "./history.ts";
import { leafs as leafsSide, opponent as oppSide } from "./nhl.ts";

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

/** Guesses for one round (pre, int2 or ot), keyed by player. */
export function roundOf(guesses: GuessMap, kind: GuessKind): Partial<Record<PlayerId, Guess>> {
  return Object.fromEntries(PLAYERS.map((p) => [p.id, guesses[`${p.id}:${kind}`]]).filter(([, g]) => g));
}

interface RotationAnchor {
  gameId: number;
  player: PlayerId;
}

/** Who guesses first in this game. Rotates one place each regular-season game from the saved anchor. */
export async function getStarter(gameId: number, schedule?: ScheduleGame[]): Promise<PlayerId> {
  const sched = (schedule ?? (await getSchedule())).slice().sort((a, b) => a.startTimeUTC.localeCompare(b.startTimeUTC));
  const anchor = (await getStore().get<RotationAnchor>("rotation")) ?? {
    gameId: sched[ROTATION_ANCHOR.gameNumber - 1]?.id ?? sched[0]?.id,
    player: ROTATION_ANCHOR.player,
  };
  const idx = sched.findIndex((g) => g.id === gameId);
  const aIdx = sched.findIndex((g) => g.id === anchor.gameId);
  if (idx < 0 || aIdx < 0) return anchor.player;
  return starterFor(idx, aIdx, anchor.player);
}

/** Admin: make `player` start this game; later games keep rotating from here. */
export async function setStarter(gameId: number, player: PlayerId) {
  await getStore().set("rotation", { gameId, player } satisfies RotationAnchor);
}

export interface PlayerLine {
  player: PlayerId;
  guesses: Partial<Record<GuessKind, Guess | "hidden">>;
  points: Partial<Record<GuessKind, number>>;
  total: number;
  /** Imported group-chat history: what the point was for. */
  notes?: Partial<Record<GuessKind, string>>;
}

export interface GameView {
  snap: GameSnapshot;
  windows: Record<GuessKind, WindowStatus>;
  result: FinalResult | null;
  lines: PlayerLine[];
  order: PlayerId[];
  turn: Record<GuessKind, PlayerId | null>;
  records: Record<string, string>;
  lineup: Lineup | null;
  teamRoster: RosterPlayer[];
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
  const [guesses, result, starter, records] = await Promise.all([
    getGuesses(gameId),
    getFinal(gameId, snap),
    getStarter(gameId),
    getRecords().catch(() => ({}) as Record<string, string>),
  ]);
  const pregame = snap.state === "FUT" || snap.state === "PRE";
  const [lineup, teamRoster] = pregame
    ? await Promise.all([getLineup().catch(() => null), getTeamRoster(TEAM).catch(() => [])])
    : [null, []];
  const order = turnOrder(starter);
  let lines = buildLines(guesses, windows, result, viewer);
  if (result && Object.keys(guesses).length === 0) {
    const hist = await getScoredGames().then((all) => all.find((g) => g.history && g.result.gameId === gameId)).catch(() => undefined);
    if (hist) lines = hist.lines;
  }
  const turn = Object.fromEntries(KINDS.map((k) => [k, whoseTurn(order, roundOf(guesses, k))])) as Record<GuessKind, PlayerId | null>;
  return { snap, windows, result, lines, order, turn, records, lineup, teamRoster };
}

export interface ScoredGame {
  game: ScheduleGame | null;
  result: FinalResult;
  lines: PlayerLine[];
  history?: boolean;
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
  const scoredGames = out.filter((x): x is ScoredGame => !!x);
  const have = new Set(scoredGames.map((g) => g.result.gameId));

  // Season history from before the app (by game number), for games with no guesses stored here.
  const season = [...sched].filter((g) => g.gameType === 2).sort((a, b) => a.startTimeUTC.localeCompare(b.startTimeUTC));
  if (season.length && String(season[0].id).startsWith(String(HISTORY_SEASON).slice(0, 4))) {
    for (let n = 1; n <= HISTORY_THROUGH; n++) {
      const g = season[n - 1];
      if (!g || have.has(g.id) || !isFinal(g.state)) continue;
      const L = leafsSide(g);
      const O = oppSide(g);
      const result: FinalResult = {
        gameId: g.id,
        startTimeUTC: g.startTimeUTC,
        leafsScore: L.score ?? 0,
        oppScore: O.score ?? 0,
        oppAbbrev: O.abbrev,
        leafsHome: g.leafsHome,
        lastPeriodType: g.lastPeriodType ?? "REG",
        otScorerId: null,
        otScorerName: null,
      };
      const lines: PlayerLine[] = PLAYERS.map(({ id }) => {
        const pts = HISTORY.filter((h) => h.game === n && h.player === id);
        return {
          player: id,
          guesses: {},
          points: Object.fromEntries(pts.map((h) => [h.kind, h.pts])),
          notes: Object.fromEntries(pts.map((h) => [h.kind, h.note])),
          total: pts.reduce((a, h) => a + h.pts, 0),
        };
      });
      scoredGames.push({ game: g, result, lines, history: true });
    }
  }
  return scoredGames.sort((a, b) => a.result.startTimeUTC.localeCompare(b.result.startTimeUTC));
}
