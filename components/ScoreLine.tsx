/* eslint-disable @next/next/no-img-element */
import { TEAM } from "@/lib/config";

export const teamLogo = (abbrev: string) => `https://assets.nhle.com/logos/nhl/svg/${abbrev}_dark.svg`;

/** A score with both teams' logos, Leafs always first: [TOR] 4–2 [NJD]. */
export default function ScoreLine({ leafs, opp, oppAbbrev, suffix }: { leafs: number; opp: number; oppAbbrev: string; suffix?: string }) {
  return (
    <span className="sl" title={`${TEAM} ${leafs}, ${oppAbbrev} ${opp}`}>
      <img src={teamLogo(TEAM)} alt={TEAM} />
      <b>{leafs}</b>
      <span className="sl-dash">–</span>
      <b>{opp}</b>
      <img src={teamLogo(oppAbbrev)} alt={oppAbbrev} />
      {suffix && <small>{suffix}</small>}
    </span>
  );
}
