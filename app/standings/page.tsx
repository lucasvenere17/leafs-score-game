import Link from "next/link";
import { TEAM } from "@/lib/config";
import { darkLogo, getStandings, type StandingRow } from "@/lib/nhl";

export const dynamic = "force-dynamic";

const VIEWS = [
  { id: "division", label: "Division" },
  { id: "wildcard", label: "Wild card" },
  { id: "conference", label: "Conference" },
  { id: "league", label: "League" },
] as const;

function Table({ rows, cut }: { rows: StandingRow[]; cut?: number }) {
  return (
    <table className="stand">
      <thead>
        <tr>
          <th>#</th>
          <th>Team</th>
          <th className="r">GP</th>
          <th className="r">W-L-OT</th>
          <th className="r">PTS</th>
          <th className="r hide-sm">DIFF</th>
          <th className="r hide-sm">L10</th>
          <th className="r">STRK</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((t, i) => (
          <tr key={t.abbrev} className={`${t.abbrev === TEAM ? "us" : ""} ${cut && i === cut - 1 ? "cut" : ""}`}>
            <td className="muted">{i + 1}</td>
            <td>
              <span className="tm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={darkLogo(t.logo)} alt="" />
                {t.abbrev}
              </span>
            </td>
            <td className="r">{t.gp}</td>
            <td className="r">
              {t.w}-{t.l}-{t.otl}
            </td>
            <td className="r">
              <b>{t.pts}</b>
            </td>
            <td className="r hide-sm">{t.diff > 0 ? `+${t.diff}` : t.diff}</td>
            <td className="r hide-sm">{t.l10}</td>
            <td className="r">{t.streak}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default async function Standings({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const raw = (await searchParams).view;
  const view = VIEWS.some((v) => v.id === raw) ? raw : "division";
  const all = await getStandings();
  const us = all.find((t) => t.abbrev === TEAM);
  const sameDiv = all.filter((t) => t.division === us?.division).sort((a, b) => a.divRank - b.divRank);
  const sameConf = all.filter((t) => t.conference === us?.conference).sort((a, b) => a.confRank - b.confRank);
  const league = [...all].sort((a, b) => a.leagueRank - b.leagueRank);
  const divisions = [...new Set(sameConf.map((t) => t.division))];

  return (
    <>
      {us && (
        <section className="hero standhero">
          <div className="hero-top">
            <span className="tag">Leafs</span>
            <span>{us.division} Division</span>
          </div>
          <div className="statrow">
            <div>
              <b>{ordinal(us.divRank)}</b>
              <small>Division</small>
            </div>
            <div>
              <b>{ordinal(us.confRank)}</b>
              <small>East</small>
            </div>
            <div>
              <b>{us.pts}</b>
              <small>Points</small>
            </div>
            <div>
              <b>
                {us.w}-{us.l}-{us.otl}
              </b>
              <small>Record</small>
            </div>
          </div>
        </section>
      )}
      <div className="seg">
        {VIEWS.map((v) => (
          <Link key={v.id} href={`/standings?view=${v.id}`} className={view === v.id ? "on" : ""}>
            {v.label}
          </Link>
        ))}
      </div>
      <div className="card">
        {view === "division" && (
          <>
            <h2>{us?.division}</h2>
            <Table rows={sameDiv} cut={3} />
            <p className="sm muted">Top 3 in each division make the playoffs, plus two wild cards per conference.</p>
          </>
        )}
        {view === "wildcard" && (
          <>
            {divisions.map((d) => (
              <div key={d} style={{ marginBottom: 14 }}>
                <h2>{d} top 3</h2>
                <Table rows={sameConf.filter((t) => t.division === d && t.divRank <= 3).sort((a, b) => a.divRank - b.divRank)} />
              </div>
            ))}
            <h2>Wild card</h2>
            <Table rows={sameConf.filter((t) => t.wildcardRank > 0).sort((a, b) => a.wildcardRank - b.wildcardRank)} cut={2} />
          </>
        )}
        {view === "conference" && (
          <>
            <h2>{us?.conference} Conference</h2>
            <Table rows={sameConf} />
          </>
        )}
        {view === "league" && (
          <>
            <h2>NHL</h2>
            <Table rows={league} />
          </>
        )}
      </div>
    </>
  );
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
