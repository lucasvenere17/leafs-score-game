// Thin wrapper around the NHL's public web API (api-web.nhle.com).
import { TEAM } from "./config.ts";

const BASE = process.env.NHL_API_BASE ?? "https://api-web.nhle.com/v1";

type Localized = string | { default: string } | undefined | null;
const txt = (v: Localized): string =>
  v == null ? "" : typeof v === "string" ? v : v.default ?? "";

export type GameState = "FUT" | "PRE" | "LIVE" | "CRIT" | "FINAL" | "OFF" | string;

export interface TeamSide {
  id: number;
  abbrev: string;
  name: string;
  place: string;
  logo: string;
  score: number | null;
  sog: number | null;
}

export interface ScheduleGame {
  id: number;
  gameType: number;
  startTimeUTC: string;
  state: GameState;
  scheduleState: string;
  home: TeamSide;
  away: TeamSide;
  leafsHome: boolean;
  lastPeriodType: string | null;
  tv: string[];
}

export interface Goal {
  period: number;
  periodType: string;
  time: string;
  playerId: number;
  name: string;
  teamAbbrev: string;
}

export interface RosterPlayer {
  playerId: number;
  name: string;
  number: number | null;
  pos: string;
  teamAbbrev: string;
  headshot: string;
}

export interface GameSnapshot {
  id: number;
  venue: string;
  gameType: number;
  startTimeUTC: string;
  state: GameState;
  period: number;
  periodType: string;
  inIntermission: boolean;
  timeRemaining: string;
  secondsRemaining: number;
  home: TeamSide;
  away: TeamSide;
  leafsHome: boolean;
  goals: Goal[];
  lastPeriodType: string | null;
  roster: RosterPlayer[];
  fetchedAt: string;
}

export const isLive = (s: GameState) => s === "LIVE" || s === "CRIT";
export const isFinal = (s: GameState) => s === "FINAL" || s === "OFF";
export const isPregame = (s: GameState) => !isLive(s) && !isFinal(s);

export const leafs = (g: { home: TeamSide; away: TeamSide; leafsHome: boolean }) =>
  g.leafsHome ? g.home : g.away;
export const opponent = (g: { home: TeamSide; away: TeamSide; leafsHome: boolean }) =>
  g.leafsHome ? g.away : g.home;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function side(t: any): TeamSide {
  return {
    id: t?.id ?? 0,
    abbrev: t?.abbrev ?? "",
    name: txt(t?.commonName) || txt(t?.name),
    place: txt(t?.placeName),
    logo: t?.logo ?? `https://assets.nhle.com/logos/nhl/svg/${t?.abbrev}_light.svg`,
    score: typeof t?.score === "number" ? t.score : null,
    sog: typeof t?.sog === "number" ? t.sog : null,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseScheduleGame(g: any): ScheduleGame {
  const home = side(g.homeTeam);
  const away = side(g.awayTeam);
  return {
    id: g.id,
    gameType: g.gameType,
    startTimeUTC: g.startTimeUTC,
    state: g.gameState,
    scheduleState: g.gameScheduleState ?? "OK",
    home,
    away,
    leafsHome: home.abbrev === TEAM,
    lastPeriodType: g.gameOutcome?.lastPeriodType ?? null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tv: (g.tvBroadcasts ?? []).filter((b: any) => b.countryCode === "CA").map((b: any) => b.network),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parsePlayByPlay(d: any): GameSnapshot {
  const home = side(d.homeTeam);
  const away = side(d.awayTeam);
  const abbrevById = new Map<number, string>([
    [home.id, home.abbrev],
    [away.id, away.abbrev],
  ]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const roster: RosterPlayer[] = (d.rosterSpots ?? []).map((r: any) => ({
    playerId: r.playerId,
    name: `${txt(r.firstName)} ${txt(r.lastName)}`.trim(),
    number: r.sweaterNumber ?? null,
    pos: r.positionCode ?? "",
    teamAbbrev: abbrevById.get(r.teamId) ?? "",
    headshot: r.headshot ?? "",
  }));
  const nameById = new Map(roster.map((r) => [r.playerId, r.name]));
  const goals: Goal[] = (d.plays ?? [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((p: any) => p.typeDescKey === "goal" && p.periodDescriptor?.periodType !== "SO")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((p: any) => {
      const id = p.details?.scoringPlayerId;
      return {
        period: p.periodDescriptor?.number ?? 0,
        periodType: p.periodDescriptor?.periodType ?? "REG",
        time: p.timeInPeriod ?? "",
        playerId: id,
        name: nameById.get(id) ?? `#${id}`,
        teamAbbrev: abbrevById.get(p.details?.eventOwnerTeamId) ?? "",
      };
    });
  return {
    id: d.id,
    venue: txt(d.venue),
    gameType: d.gameType,
    startTimeUTC: d.startTimeUTC,
    state: d.gameState,
    period: d.periodDescriptor?.number ?? 0,
    periodType: d.periodDescriptor?.periodType ?? "REG",
    inIntermission: !!d.clock?.inIntermission,
    timeRemaining: d.clock?.timeRemaining ?? "",
    secondsRemaining: d.clock?.secondsRemaining ?? 0,
    home,
    away,
    leafsHome: home.abbrev === TEAM,
    goals,
    lastPeriodType: d.gameOutcome?.lastPeriodType ?? null,
    roster,
    fetchedAt: new Date().toISOString(),
  };
}

async function getJson(path: string, revalidate: number | false) {
  const res = await fetch(`${BASE}${path}`, {
    ...(revalidate === false ? { cache: "no-store" as const } : { next: { revalidate } }),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`NHL API ${path} returned ${res.status}`);
  return res.json();
}

/** Regular-season Leafs games for the current season. */
export async function getSchedule(): Promise<ScheduleGame[]> {
  const d = await getJson(`/club-schedule-season/${TEAM}/now`, 30);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (d.games ?? []).map(parseScheduleGame).filter((g: ScheduleGame) => g.gameType === 2);
}

/** Live (uncached) snapshot of one game. */
export async function getGame(id: number | string): Promise<GameSnapshot> {
  return parsePlayByPlay(await getJson(`/gamecenter/${id}/play-by-play`, false));
}

/** Logo for dark backgrounds. */
export const darkLogo = (url: string) => url.replace("_light", "_dark");

/** Season records ("W-L-OTL") by team abbreviation. */
export async function getRecords(): Promise<Record<string, string>> {
  const d = await getJson("/standings/now", 600);
  return Object.fromEntries(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (d.standings ?? []).map((t: any) => [txt(t.teamAbbrev), `${t.wins}-${t.losses}-${t.otLosses}`]),
  );
}

export interface StandingRow {
  abbrev: string;
  name: string;
  logo: string;
  division: string;
  conference: string;
  gp: number;
  w: number;
  l: number;
  otl: number;
  pts: number;
  diff: number;
  streak: string;
  l10: string;
  divRank: number;
  confRank: number;
  leagueRank: number;
  wildcardRank: number;
}

export async function getStandings(): Promise<StandingRow[]> {
  const d = await getJson("/standings/now", 600);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (d.standings ?? []).map((t: any) => ({
    abbrev: txt(t.teamAbbrev),
    name: txt(t.teamCommonName) || txt(t.teamName),
    logo: t.teamLogo ?? `https://assets.nhle.com/logos/nhl/svg/${txt(t.teamAbbrev)}_light.svg`,
    division: t.divisionName ?? "",
    conference: t.conferenceName ?? "",
    gp: t.gamesPlayed ?? 0,
    w: t.wins ?? 0,
    l: t.losses ?? 0,
    otl: t.otLosses ?? 0,
    pts: t.points ?? 0,
    diff: t.goalDifferential ?? 0,
    streak: t.streakCode ? `${t.streakCode}${t.streakCount ?? ""}` : "",
    l10: t.l10Wins != null ? `${t.l10Wins}-${t.l10Losses}-${t.l10OtLosses}` : "",
    divRank: t.divisionSequence ?? 0,
    confRank: t.conferenceSequence ?? 0,
    leagueRank: t.leagueSequence ?? 0,
    wildcardRank: t.wildcardSequence ?? 0,
  }));
}

/** Current team roster (numbers and headshots), used to dress up the projected lineup. */
export async function getTeamRoster(team: string): Promise<RosterPlayer[]> {
  const d = await getJson(`/roster/${team}/current`, 3600);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return [...(d.forwards ?? []), ...(d.defensemen ?? []), ...(d.goalies ?? [])].map((p: any) => ({
    playerId: p.id,
    name: `${txt(p.firstName)} ${txt(p.lastName)}`,
    number: p.sweaterNumber ?? null,
    pos: p.positionCode === "D" || p.positionCode === "G" ? p.positionCode : "F",
    teamAbbrev: team,
    headshot: p.headshot ?? "",
  }));
}
