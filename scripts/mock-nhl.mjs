// Local stand-in for api-web.nhle.com, for testing guess windows without a real game.
// Usage: node scripts/mock-nhl.mjs  then  NHL_API_BASE=http://localhost:4010/v1 npm run dev
// Change the live game's phase: curl localhost:4010/phase/<pre|p1|int2|p3|endreg|ot|otgoal|final|finalso>
import http from "node:http";
import { readFileSync } from "node:fs";

const base = JSON.parse(readFileSync(new URL("../tests/fixtures/pbp-2025020001.json", import.meta.url), "utf8"));
const LIVE_ID = 2026020600;
let phase = "pre";

const TOR = { id: 10, abbrev: "TOR", commonName: { default: "Maple Leafs" }, placeName: { default: "Toronto" }, logo: "https://assets.nhle.com/logos/nhl/svg/TOR_light.svg" };
const BOS = { id: 6, abbrev: "BOS", commonName: { default: "Bruins" }, placeName: { default: "Boston" }, logo: "https://assets.nhle.com/logos/nhl/svg/BOS_light.svg" };
const MTL = { id: 8, abbrev: "MTL", commonName: { default: "Canadiens" }, placeName: { default: "Montréal" }, logo: "https://assets.nhle.com/logos/nhl/svg/MTL_light.svg" };

const day = (offset, hour = 0) => new Date(Date.UTC(2026, 11, 16 + offset, hour)).toISOString().replace(".000", "");

// Past games: one regulation, one OT, one shootout.
const past = [
  { id: 2026020500, start: day(-6), home: TOR, away: MTL, hs: 4, as: 2, lp: "REG", ot: null },
  { id: 2026020510, start: day(-4), home: BOS, away: TOR, hs: 2, as: 3, lp: "OT", ot: { player: 8479318, team: TOR } },
  { id: 2026020520, start: day(-2), home: TOR, away: BOS, hs: 3, as: 2, lp: "SO", ot: null },
];

function roster() {
  const names = [
    [8479318, "Auston", "Matthews", 34, "C", TOR], [8475166, "John", "Tavares", 91, "C", TOR], [8477939, "William", "Nylander", 88, "R", TOR],
    [8480801, "Morgan", "Rielly", 44, "D", TOR], [8479361, "Joseph", "Woll", 60, "G", TOR],
    [8477956, "David", "Pastrnak", 88, "R", BOS], [8478443, "Brad", "Marchand", 63, "L", BOS], [8476792, "Charlie", "McAvoy", 73, "D", BOS],
    [8477493, "Nick", "Suzuki", 14, "C", MTL], [8481540, "Cole", "Caufield", 22, "R", MTL],
  ];
  return names.map(([playerId, f, l, n, pos, t]) => ({ teamId: t.id, playerId, firstName: { default: f }, lastName: { default: l }, sweaterNumber: n, positionCode: pos, headshot: `https://assets.nhle.com/mugs/nhl/20262027/${t.abbrev}/${playerId}.png` }));
}

function goal(period, type, playerId, team) {
  return { typeDescKey: "goal", periodDescriptor: { number: period, periodType: type }, timeInPeriod: "05:00", details: { scoringPlayerId: playerId, eventOwnerTeamId: team.id } };
}

function liveState() {
  const p = {
    pre: { st: "FUT", n: 1, t: "REG", int: false, sec: 1200, h: 0, a: 0, goals: [] },
    p1: { st: "LIVE", n: 1, t: "REG", int: false, sec: 600, h: 1, a: 0, goals: [goal(1, "REG", 8479318, TOR)] },
    int2: { st: "LIVE", n: 2, t: "REG", int: true, sec: 0, h: 1, a: 1, goals: [goal(1, "REG", 8479318, TOR), goal(2, "REG", 8477956, BOS)] },
    p3: { st: "LIVE", n: 3, t: "REG", int: false, sec: 400, h: 1, a: 1, goals: [goal(1, "REG", 8479318, TOR), goal(2, "REG", 8477956, BOS)] },
    p3goal: { st: "LIVE", n: 3, t: "REG", int: false, sec: 300, h: 2, a: 1, goals: [goal(1, "REG", 8479318, TOR), goal(2, "REG", 8477956, BOS), goal(3, "REG", 8479318, TOR)] },
    endreg: { st: "LIVE", n: 3, t: "REG", int: true, sec: 0, h: 1, a: 1, goals: [goal(1, "REG", 8479318, TOR), goal(2, "REG", 8477956, BOS)] },
    ot: { st: "LIVE", n: 4, t: "OT", int: false, sec: 280, h: 1, a: 1, goals: [goal(1, "REG", 8479318, TOR), goal(2, "REG", 8477956, BOS)] },
    otgoal: { st: "FINAL", n: 4, t: "OT", int: false, sec: 150, h: 2, a: 1, lp: "OT", goals: [goal(1, "REG", 8479318, TOR), goal(2, "REG", 8477956, BOS), goal(4, "OT", 8475166, TOR)] },
    final: { st: "OFF", n: 4, t: "OT", int: false, sec: 150, h: 2, a: 1, lp: "OT", goals: [goal(1, "REG", 8479318, TOR), goal(2, "REG", 8477956, BOS), goal(4, "OT", 8475166, TOR)] },
    finalso: { st: "OFF", n: 5, t: "SO", int: false, sec: 0, h: 2, a: 1, lp: "SO", goals: [goal(1, "REG", 8479318, TOR), goal(2, "REG", 8477956, BOS), goal(5, "SO", 8475166, TOR)] },
  }[phase];
  return p;
}

function pbp(id) {
  const pg = past.find((g) => g.id === id);
  if (pg) {
    const goals = pg.ot ? [goal(4, "OT", pg.ot.player, pg.ot.team)] : [];
    return { ...base, id, startTimeUTC: pg.start, gameState: "OFF", periodDescriptor: { number: pg.lp === "REG" ? 3 : pg.lp === "OT" ? 4 : 5, periodType: pg.lp },
      homeTeam: { ...pg.home, score: pg.hs, sog: 30 }, awayTeam: { ...pg.away, score: pg.as, sog: 28 }, clock: { timeRemaining: "00:00", secondsRemaining: 0, inIntermission: false },
      gameOutcome: { lastPeriodType: pg.lp }, plays: goals, rosterSpots: roster() };
  }
  const s = liveState();
  const mm = String(Math.floor(s.sec / 60)).padStart(2, "0") + ":" + String(s.sec % 60).padStart(2, "0");
  return { ...base, venue: { default: "Scotiabank Arena" }, id: LIVE_ID, startTimeUTC: day(0, 0), gameState: s.st, periodDescriptor: { number: s.n, periodType: s.t },
    homeTeam: { ...TOR, score: s.st === "FUT" ? undefined : s.h, sog: 20 }, awayTeam: { ...BOS, score: s.st === "FUT" ? undefined : s.a, sog: 18 },
    clock: { timeRemaining: mm, secondsRemaining: s.sec, inIntermission: s.int, running: !s.int },
    gameOutcome: s.lp ? { lastPeriodType: s.lp } : undefined, plays: s.goals, rosterSpots: roster() };
}

function schedule() {
  const s = liveState();
  // 32 earlier finished games so the season has 35 played before tonight.
  const early = Array.from({ length: 32 }, (_, i) => ({ id: 2026020001 + i * 10, gameType: 2, startTimeUTC: new Date(Date.UTC(2026, 9, 8) + i * 2 * 864e5).toISOString().replace(".000", ""), gameState: "OFF", homeTeam: { ...TOR, score: 3 }, awayTeam: { ...MTL, score: i % 2 ? 4 : 2 }, gameOutcome: { lastPeriodType: i === 3 ? "OT" : "REG" } }));
  const games = [
    ...early,
    ...past.map((g) => ({ id: g.id, gameType: 2, startTimeUTC: g.start, gameState: "OFF", homeTeam: { ...g.home, score: g.hs }, awayTeam: { ...g.away, score: g.as }, gameOutcome: { lastPeriodType: g.lp } })),
    { id: LIVE_ID, gameType: 2, startTimeUTC: day(0, 0), gameState: s.st, homeTeam: { ...TOR, score: s.h }, awayTeam: { ...BOS, score: s.a }, gameOutcome: s.lp ? { lastPeriodType: s.lp } : undefined },
    { id: 2026020610, gameType: 2, startTimeUTC: day(2, 0), gameState: "FUT", homeTeam: MTL, awayTeam: TOR, tvBroadcasts: [{ countryCode: "CA", network: "SNO" }, { countryCode: "CA", network: "TSN4" }, { countryCode: "CA", network: "TVAS" }] },
    { id: 2026020620, gameType: 2, startTimeUTC: day(20, 0), gameState: "FUT", homeTeam: TOR, awayTeam: MTL, tvBroadcasts: [{ countryCode: "CA", network: "CBC" }, { countryCode: "CA", network: "SN" }, { countryCode: "CA", network: "City" }, { countryCode: "CA", network: "Prime" }] },
  ];
  return { games };
}

http.createServer((req, res) => {
  const url = req.url ?? "";
  let body;
  if (url.startsWith("/phase/")) { phase = url.split("/")[2]; body = { phase }; }
  else if (url.includes("/club-schedule-season/")) body = schedule();
  else if (url.includes("/standings/now"))
    body = { standings: [["TOR", 19, 10, 4], ["FLA", 20, 11, 2], ["TBL", 18, 12, 3], ["BOS", 17, 13, 3], ["DET", 16, 14, 3], ["MTL", 15, 14, 4], ["OTT", 14, 15, 4], ["BUF", 12, 17, 4]].map(([a, w, l, o], i) => ({ teamAbbrev: { default: a }, teamCommonName: { default: a }, teamLogo: `https://assets.nhle.com/logos/nhl/svg/${a}_light.svg`, divisionName: "Atlantic", conferenceName: "Eastern", gamesPlayed: w + l + o, wins: w, losses: l, otLosses: o, points: w * 2 + o, goalDifferential: 10 - i * 3, streakCode: "W", streakCount: 2, l10Wins: 6, l10Losses: 3, l10OtLosses: 1, divisionSequence: i + 1, conferenceSequence: i + 1, leagueSequence: i + 2, wildcardSequence: i > 2 ? i - 2 : 0 })).sort((a, b) => b.points - a.points).map((t, i) => ({ ...t, divisionSequence: i + 1, conferenceSequence: i + 1, wildcardSequence: i > 2 ? i - 2 : 0 })) };
  else { const m = url.match(/gamecenter\/(\d+)\/play-by-play/); if (m) body = pbp(Number(m[1])); }
  res.writeHead(body ? 200 : 404, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body ?? { error: "not found" }));
}).listen(4010, () => console.log("mock NHL API on http://localhost:4010/v1"));
