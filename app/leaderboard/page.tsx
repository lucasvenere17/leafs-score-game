import Link from "next/link";
import ScoreLine from "@/components/ScoreLine";
import { FamilyAvatar } from "@/components/Jersey";
import { PLAYERS, playerName, type PlayerId } from "@/lib/config";
import { fmtDate } from "@/lib/format";
import { getScoredGames } from "@/lib/game";
import { isSkip, KINDS, type Guess, type GuessKind, type ScoreGuess, type ScorerGuess } from "@/lib/rules";

export const dynamic = "force-dynamic";

const KIND_SHORT: Record<GuessKind, string> = { pre: "1st period score", int2: "3rd period score", ot: "OT scorer" };
const KIND_COLOR: Record<GuessKind, string> = { pre: "#ffffff", int2: "#3d7bff", ot: "#ffc72c" };

export default async function Leaderboard() {
  const games = await getScoredGames();
  const totals = Object.fromEntries(PLAYERS.map((p) => [p.id, { total: 0, pre: 0, int2: 0, ot: 0 }])) as Record<
    PlayerId,
    { total: number } & Record<GuessKind, number>
  >;
  const log: { date: string; gameId: number; vs: string; player: PlayerId; kind: GuessKind; pts: number; detail: React.ReactNode }[] = [];
  for (const g of games) {
    for (const l of g.lines) {
      for (const k of KINDS) {
        const pts = l.points[k] ?? 0;
        if (!pts) continue;
        totals[l.player][k] += pts;
        totals[l.player].total += pts;
        const guess = l.guesses[k] as Guess;
        const detail = !guess
          ? (l.notes?.[k] ?? "")
          : isSkip(guess)
            ? ""
          : k === "ot"
            ? (guess as ScorerGuess).playerName
            : <ScoreLine leafs={(guess as ScoreGuess).leafs} opp={(guess as ScoreGuess).opp} oppAbbrev={g.result.oppAbbrev} />;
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
  const max = Math.max(1, ...ranked.map((p) => totals[p.id].total));
  const Pod = ({ i }: { i: number }) => {
    const p = ranked[i];
    if (!p) return <div />;
    return (
      <div className={`pod p${i + 1}`}>
        {i === 0 && totals[p.id].total > 0 && <div className="crown">Leader</div>}
        <FamilyAvatar id={p.id} className="av" />
        <div className="nm">{p.name}</div>
        <div className="block">
          <b>{totals[p.id].total}</b>
          <small>pts</small>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="card">
        <div className="card-head">
          <h2>Family standings</h2>
          <Link href="/history" className="mini-btn">
            🏆 League history
          </Link>
        </div>
        <div className="cup">
          <Pod i={1} />
          <Pod i={0} />
          <Pod i={2} />
        </div>
        <div className="bars">
          {ranked.map((p) => (
            <div className="barrow" key={p.id}>
              <b>{p.name}</b>
              <div className="track">
                {KINDS.map((k) => (
                  <i key={k} style={{ width: `${(totals[p.id][k] / max) * 100}%`, background: KIND_COLOR[k] }} />
                ))}
              </div>
              <b className="r">{totals[p.id].total}</b>
            </div>
          ))}
        </div>
        <div className="legend">
          {KINDS.map((k) => (
            <span key={k}>
              <i style={{ background: KIND_COLOR[k] }} />
              {KIND_SHORT[k]}
            </span>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>Scoring history</h2>
        {log.length === 0 && <p className="muted">No points yet. Somebody nail a final score!</p>}
        <table>
          <tbody>
            {log.reverse().map((e, i) => (
              <tr key={i}>
                <td className="sm muted">
                  <Link href={`/game/${e.gameId}`}>{fmtDate(e.date)}</Link>
                  <br />
                  {e.vs}
                </td>
                <td>
                  <span className="fam">
                    <FamilyAvatar id={e.player} />
                    {playerName(e.player)}
                  </span>
                </td>
                <td className="sm">
                  {KIND_SHORT[e.kind]}
                  <br />
                  <b>{e.detail}</b>
                </td>
                <td className="r hit">+{e.pts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
