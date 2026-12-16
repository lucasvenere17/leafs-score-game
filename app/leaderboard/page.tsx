import Link from "next/link";
import { PLAYERS, playerName, type PlayerId } from "@/lib/config";
import { fmtDate } from "@/lib/format";
import { getScoredGames } from "@/lib/game";
import { KINDS, type GuessKind, type ScoreGuess, type ScorerGuess } from "@/lib/rules";

export const dynamic = "force-dynamic";

const KIND_SHORT: Record<GuessKind, string> = { pre: "Pre-game score", int2: "2nd int. score", ot: "OT scorer" };

export default async function Leaderboard() {
  const games = await getScoredGames();
  const totals = Object.fromEntries(
    PLAYERS.map((p) => [p.id, { total: 0, pre: 0, int2: 0, ot: 0, games: 0 }]),
  ) as Record<PlayerId, { total: number; pre: number; int2: number; ot: number; games: number }>;

  const log: { date: string; gameId: number; vs: string; player: PlayerId; kind: GuessKind; pts: number; detail: string }[] = [];
  for (const g of games) {
    for (const l of g.lines) {
      if (Object.keys(l.guesses).length) totals[l.player].games++;
      for (const k of KINDS) {
        const pts = l.points[k] ?? 0;
        if (!pts) continue;
        totals[l.player][k]++;
        totals[l.player].total += pts;
        const guess = l.guesses[k];
        const detail =
          k === "ot" ? (guess as ScorerGuess).playerName : `${(guess as ScoreGuess).leafs}-${(guess as ScoreGuess).opp}`;
        log.push({
          date: g.result.startTimeUTC,
          gameId: g.result.gameId,
          vs: `${g.result.leafsHome ? "vs" : "@"} ${g.result.oppAbbrev}`,
          player: l.player,
          kind: k,
          pts,
          detail,
        });
      }
    }
  }
  const ranked = [...PLAYERS].sort((a, b) => totals[b.id].total - totals[a.id].total);
  const place = (i: number) => ["1st", "2nd", "3rd"][i];

  return (
    <>
      <div className="podium">
        {ranked.map((p, i) => (
          <div key={p.id} className={`spot ${i === 0 && totals[p.id].total > 0 ? "first" : ""}`}>
            <div className="rank">{place(i)}</div>
            <div className="name">{p.name}</div>
            <div className="big">{totals[p.id].total}</div>
            <div className="small" style={{ opacity: 0.75 }}>pts</div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Breakdown</h2>
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th className="num">Pre-game (3)</th>
              <th className="num">2nd int. (1)</th>
              <th className="num">OT (1)</th>
              <th className="num">Games</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((p) => (
              <tr key={p.id}>
                <td><b>{p.name}</b></td>
                <td className="num">{totals[p.id].pre}</td>
                <td className="num">{totals[p.id].int2}</td>
                <td className="num">{totals[p.id].ot}</td>
                <td className="num">{totals[p.id].games}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted">Number of correct guesses of each kind. Games counts games with at least one guess.</p>
      </div>

      <div className="card">
        <h2>Who scored when</h2>
        {log.length === 0 && <p className="muted">No points yet. Somebody nail a final score!</p>}
        <table>
          <tbody>
            {log.reverse().map((e, i) => (
              <tr key={i}>
                <td className="small muted">
                  <Link href={`/game/${e.gameId}`}>{fmtDate(e.date)}</Link>
                  <br />
                  {e.vs}
                </td>
                <td><b>{playerName(e.player)}</b></td>
                <td className="small">
                  {KIND_SHORT[e.kind]}: {e.detail}
                </td>
                <td className="num pts">+{e.pts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
