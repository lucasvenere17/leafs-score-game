// Leafs line combinations from Daily Faceoff (projected, updated through the day,
// usually confirmed after the morning skate). Parsed defensively from the page's data.

export interface LinePlayer {
  name: string;
  pos: string; // lw, c, rw, ld, rd, g
  group: string; // f1..f4, d1..d3, g1, g2
  injury?: string;
}

export interface Lineup {
  forwards: LinePlayer[][];
  defense: LinePlayer[][];
  goalies: LinePlayer[];
  powerPlay: LinePlayer[][];
  penaltyKill: LinePlayer[][];
  injuries: LinePlayer[];
  updated: string | null;
  source: string | null;
}

const URL_LINES = "https://www.dailyfaceoff.com/teams/toronto-maple-leafs/line-combinations";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function walk(node: any, out: any[]) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) return node.forEach((n) => walk(n, out));
  if (typeof node.positionIdentifier === "string" && (node.name || node.playerName)) out.push(node);
  for (const v of Object.values(node)) walk(v, out);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function findKey(node: any, re: RegExp): string | null {
  if (!node || typeof node !== "object") return null;
  for (const [k, v] of Object.entries(node)) {
    if (re.test(k) && typeof v === "string") return v;
    const f = findKey(v, re);
    if (f) return f;
  }
  return null;
}

export function parseLineup(html: string): Lineup | null {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  const data = JSON.parse(m[1]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const raw: any[] = [];
  walk(data, raw);
  if (!raw.length) return null;
  const seen = new Set<string>();
  const players: LinePlayer[] = raw
    .map((p) => ({
      name: p.name ?? p.playerName,
      pos: String(p.positionIdentifier).toLowerCase(),
      group: String(p.groupIdentifier ?? "").toLowerCase(),
      injury: p.injuryStatus ?? undefined,
    }))
    .filter((p) => {
      const k = `${p.group}:${p.pos}:${p.name}`;
      return seen.has(k) ? false : (seen.add(k), true);
    });
  const groups = (prefix: string, n: number, order: string[]) =>
    Array.from({ length: n }, (_, i) =>
      players
        .filter((p) => p.group === `${prefix}${i + 1}`)
        .sort((a, b) => order.indexOf(a.pos) - order.indexOf(b.pos)),
    ).filter((g) => g.length);
  const lineup: Lineup = {
    forwards: groups("f", 4, ["lw", "c", "rw"]),
    defense: groups("d", 3, ["ld", "rd"]),
    goalies: players
      .filter((p) => /^g\d*$/.test(p.group) || /^g\d*$/.test(p.pos))
      .sort((a, b) => (a.pos + a.group).localeCompare(b.pos + b.group)),
    powerPlay: [1, 2].map((n) => players.filter((p) => new RegExp(`^(pp|powerplay)_?${n}$`).test(p.group))).filter((g) => g.length),
    penaltyKill: [1, 2].map((n) => players.filter((p) => new RegExp(`^(pk|penaltykill)_?${n}$`).test(p.group))).filter((g) => g.length),
    injuries: players.filter((p) => /^(ir|inj|injur|out)/.test(p.group)),
    updated: findKey(data, /^(updatedAt|lastUpdated|updated_at)$/),
    source: findKey(data, /^(sourceName|source)$/),
  };
  return lineup.forwards.length ? lineup : null;
}

export async function getLineup(): Promise<Lineup | null> {
  const r = await fetch(URL_LINES, { next: { revalidate: 600 }, headers: { "User-Agent": "Mozilla/5.0 (family Leafs app)" } });
  if (!r.ok) return null;
  return parseLineup(await r.text());
}
