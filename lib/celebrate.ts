// "You scored!" pop-ups: points a player earned that they haven't seen yet.
import type { PlayerId } from "./config.ts";
import { getScoredGames } from "./game.ts";
import { KINDS, KIND_LABEL, type GuessKind } from "./rules.ts";
import { getStore } from "./store.ts";

export interface Celebration {
  gameId: number;
  startTimeUTC: string;
  opp: string;
  leafsHome: boolean;
  final: string; // e.g. "4-2 OT" (Leafs first)
  leafsScore: number;
  oppScore: number;
  lastPeriodType: string;
  total: number;
  items: { kind: GuessKind; label: string; pts: number; guess: string; score?: { leafs: number; opp: number } }[];
}

const seenKey = (p: PlayerId) => `seen:${p}`;
const initKey = (p: PlayerId) => `seen-init:${p}`;

/** Finished games where `player` earned points and hasn't seen the celebration yet. */
export async function unseenPoints(player: PlayerId): Promise<Celebration[]> {
  const store = getStore();
  const games = (await getScoredGames()).filter((g) => !g.history);
  // First time: everything already played counts as seen, so nobody gets a flood of old pop-ups.
  if (!(await store.get<boolean>(initKey(player)))) {
    for (const g of games) await store.sadd(seenKey(player), String(g.result.gameId));
    await store.set(initKey(player), true);
    return [];
  }
  const seen = new Set(await store.smembers(seenKey(player)));
  const out: Celebration[] = [];
  for (const g of games) {
    if (seen.has(String(g.result.gameId))) continue;
    const line = g.lines.find((l) => l.player === player);
    if (!line || !line.total) {
      await store.sadd(seenKey(player), String(g.result.gameId)); // nothing to celebrate
      continue;
    }
    const r = g.result;
    out.push({
      gameId: r.gameId,
      startTimeUTC: r.startTimeUTC,
      opp: r.oppAbbrev,
      leafsHome: r.leafsHome,
      final: `${r.leafsScore}-${r.oppScore}${r.lastPeriodType !== "REG" ? ` ${r.lastPeriodType}` : ""}`,
      leafsScore: r.leafsScore,
      oppScore: r.oppScore,
      lastPeriodType: r.lastPeriodType,
      total: line.total,
      items: KINDS.filter((k) => (line.points[k] ?? 0) > 0).map((k) => {
        const gs = line.guesses[k];
        let guess = "";
        let score: { leafs: number; opp: number } | undefined;
        if (gs && gs !== "hidden" && "leafs" in gs) {
          guess = `${gs.leafs}-${gs.opp}`;
          score = { leafs: gs.leafs, opp: gs.opp };
        }
        else if (gs && gs !== "hidden" && "playerName" in gs) guess = gs.playerName;
        return { kind: k, label: KIND_LABEL[k], pts: line.points[k]!, guess, score };
      }),
    });
  }
  return out;
}

export async function markSeen(player: PlayerId, gameIds: number[]) {
  for (const id of gameIds) await getStore().sadd(seenKey(player), String(id));
}
