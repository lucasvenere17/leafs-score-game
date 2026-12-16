import Link from "next/link";
import { FamilyAvatar } from "@/components/Jersey";
import { PLAYERS, playerName, type PlayerId } from "@/lib/config";
import { getScoredGames } from "@/lib/game";
import { PAST_SEASONS } from "@/lib/league-history";

export const dynamic = "force-dynamic";

export default async function History() {
  const games = await getScoredGames();
  const current = Object.fromEntries(PLAYERS.map((p) => [p.id, 0])) as Record<PlayerId, number>;
  for (const g of games) for (const l of g.lines) current[l.player] += l.total;

  const winners = (pts: Record<PlayerId, number>) => {
    const max = Math.max(...Object.values(pts));
    return PLAYERS.filter((p) => pts[p.id] === max && max > 0).map((p) => p.id);
  };
  const titles = Object.fromEntries(PLAYERS.map((p) => [p.id, 0])) as Record<PlayerId, number>;
  const allTime = { ...current };
  for (const s of PAST_SEASONS) {
    for (const w of winners(s.points)) titles[w]++;
    for (const p of PLAYERS) allTime[p.id] += s.points[p.id] ?? 0;
  }
  const ranked = [...PLAYERS].sort((a, b) => titles[b.id] - titles[a.id] || allTime[b.id] - allTime[a.id]);

  return (
    <>
      <p className="sm">
        <Link href="/leaderboard">◀ This season</Link>
      </p>
      <div className="card">
        <h2>Trophy case</h2>
        <p className="sm muted" style={{ marginTop: 0 }}>
          Season titles won, all time.
        </p>
        <div className="trophies">
          {ranked.map((p) => (
            <div key={p.id} className="trophy">
              <FamilyAvatar id={p.id} />
              <b>{p.name}</b>
              <div className="cups">{titles[p.id] ? "🏆".repeat(titles[p.id]) : "—"}</div>
              <small className="muted">
                {titles[p.id]} title{titles[p.id] === 1 ? "" : "s"} · {allTime[p.id]} pts all-time
              </small>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>Season by season</h2>
        <table>
          <thead>
            <tr>
              <th>Season</th>
              {PLAYERS.map((p) => (
                <th key={p.id} className="r">
                  {p.name}
                </th>
              ))}
              <th>Champ</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <b>2026-27</b>
                <br />
                <small className="muted">in progress</small>
              </td>
              {PLAYERS.map((p) => (
                <td key={p.id} className="r">
                  {current[p.id]}
                </td>
              ))}
              <td className="muted sm">Leading: {winners(current).map(playerName).join(", ") || "—"}</td>
            </tr>
            {PAST_SEASONS.map((s) => (
              <tr key={s.season}>
                <td>
                  <b>{s.season}</b>
                  {s.note && (
                    <>
                      <br />
                      <small className="muted">{s.note}</small>
                    </>
                  )}
                </td>
                {PLAYERS.map((p) => (
                  <td key={p.id} className={`r ${winners(s.points).includes(p.id) ? "hit" : ""}`}>
                    {s.points[p.id] ?? "–"}
                  </td>
                ))}
                <td>🏆 {winners(s.points).map(playerName).join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {PAST_SEASONS.length === 0 && (
          <p className="sm muted">Past seasons go here once they&apos;re added. Send the final totals for each season you&apos;ve played.</p>
        )}
      </div>
    </>
  );
}
