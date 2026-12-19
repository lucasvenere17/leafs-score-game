import Link from "next/link";
import ScrollToNext from "@/components/ScrollToNext";
import TvLogos from "@/components/TvLogos";
import ScoreLine from "@/components/ScoreLine";
import { FamilyAvatar } from "@/components/Jersey";
import { playerName } from "@/lib/config";
import { fmtDate, fmtMonth, fmtTime } from "@/lib/format";
import { getScoredGames } from "@/lib/game";
import { darkLogo, getSchedule, isFinal, isLive, leafs, opponent } from "@/lib/nhl";
import { outcome, suffix } from "@/lib/outcome";

export const dynamic = "force-dynamic";

export default async function Schedule() {
  const games = (await getSchedule()).sort((a, b) => a.startTimeUTC.localeCompare(b.startTimeUTC));
  let scoredError: string | null = null;
  const scored = await getScoredGames(games).catch((e) => {
    scoredError = (e as Error).message;
    return [];
  });
  const byId = new Map(scored.map((s) => [s.result.gameId, s]));
  const nextId = games.find((g) => !isFinal(g.state))?.id;

  let lastMonth = "";
  return (
    <>
      <ScrollToNext />
      {scoredError && <p className="err">{scoredError}</p>}
      {games.map((g) => {
        const month = fmtMonth(g.startTimeUTC);
        const header = month !== lastMonth ? <h3 className="month">{month}</h3> : null;
        lastMonth = month;
        const L = leafs(g);
        const O = opponent(g);
        const final = isFinal(g.state);
        const live = isLive(g.state);
        const s = byId.get(g.id);
        const o = final ? outcome(L.score ?? 0, O.score ?? 0, g.lastPeriodType) : null;
        return (
          <div key={g.id}>
            {header}
            <Link
              href={`/game/${g.id}`}
              id={g.id === nextId ? "next" : undefined}
              className={`row ${live ? "live" : g.id === nextId ? "next" : ""}`}
            >
              <div className="when">
                <b>{fmtDate(g.startTimeUTC)}</b>
                {live ? <span className="l">LIVE</span> : final ? (g.leafsHome ? "Home" : "Away") : fmtTime(g.startTimeUTC)}
              </div>
              <div className="opp">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={darkLogo(O.logo)} alt="" />
                <span>
                  {g.leafsHome ? "vs" : "@"} {O.place || O.abbrev}
                </span>
              </div>
              <div className="res">
                {live && (
                  <ScoreLine leafs={L.score ?? 0} opp={O.score ?? 0} oppAbbrev={O.abbrev} />
                )}
                {o && (
                  <>
                    <span className={o.cls}>{o.label}</span> <ScoreLine leafs={L.score ?? 0} opp={O.score ?? 0} oppAbbrev={O.abbrev} />
                    <span className="sm muted">{suffix(g.lastPeriodType)}</span>
                  </>
                )}
                {!final && !live && <TvLogos tv={g.tv} />}
              </div>
              {s && (s.history || s.lines.some((l) => Object.keys(l.guesses).length)) && (
                <div className="chips">
                  {s.lines.map((l) => (
                    <span key={l.player} className={`chip ${l.total ? "got" : ""}`}>
                      <FamilyAvatar id={l.player} />
                      {playerName(l.player)} {l.total ? `+${l.total}` : "0"}
                    </span>
                  ))}
                </div>
              )}
            </Link>
          </div>
        );
      })}
    </>
  );
}
