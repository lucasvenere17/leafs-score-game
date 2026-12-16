/* eslint-disable @next/next/no-img-element */
// Canadian TV networks from the NHL schedule (e.g. "SN", "SNO", "TSN4", "CBC", "Prime", "City").

type Net = { logo: string; name: string; sub?: string };

const SN_SUB: Record<string, string> = { SN: "", SNO: "ONT", SNE: "EAST", SNW: "WEST", SNP: "PAC", SN1: "ONE", SN360: "360" };

export function network(code: string): Net | null {
  const c = code.toUpperCase().replace(/\s+/g, "");
  if (c in SN_SUB) return { logo: "/networks/sportsnet.png", name: `Sportsnet ${SN_SUB[c]}`.trim(), sub: SN_SUB[c] || undefined };
  if (c.startsWith("SPORTSNET")) return { logo: "/networks/sportsnet.png", name: code };
  const tsn = c.match(/^TSN(\d)?$/);
  if (tsn) return { logo: "/networks/tsn.png", name: code, sub: tsn[1] };
  if (c === "CBC") return { logo: "/networks/cbc.svg", name: "CBC", sub: "CBC" };
  if (c.startsWith("PRIME") || c === "AMAZON") return { logo: "/networks/prime.png", name: "Prime Video" };
  if (c === "CITY" || c === "CITYTV") return { logo: "/networks/citytv.png", name: "Citytv" };
  return null;
}

const FRENCH = /^(TVAS\d?|RDS\d?)$/i;

export default function TvLogos({ tv }: { tv: string[] }) {
  // The family watches in English: drop French feeds when there's an English one.
  const list = tv.some((t) => !FRENCH.test(t)) ? tv.filter((t) => !FRENCH.test(t)) : tv;
  if (!list.length) return null;
  return (
    <span className="tv">
      {list.map((t) => {
        const n = network(t);
        return n ? (
          <span key={t} className="tv-chip" title={n.name}>
            <img src={n.logo} alt={n.name} />
            {n.sub && <b>{n.sub}</b>}
          </span>
        ) : (
          <span key={t} className="tv-chip text">
            {t}
          </span>
        );
      })}
    </span>
  );
}
