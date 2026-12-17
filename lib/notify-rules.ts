// Pure rules for which push notifications a game should send right now.
// The sender keeps a set of keys already sent per game, so each notification goes out once.
import { PLAYERS, TIME_ZONE, type PlayerId } from "./config.ts";
import { isFinal, leafs, opponent, type GameSnapshot } from "./nhl.ts";
import { KIND_LABEL, type GuessKind, type WindowStatus } from "./rules.ts";

export interface PlanInput {
  snap: GameSnapshot;
  windows: Record<GuessKind, WindowStatus>;
  turn: Record<GuessKind, PlayerId | null>;
  order: PlayerId[];
  /** Who has a guess (or skip) in each round. */
  done: Record<GuessKind, PlayerId[]>;
  /** Points per player once the game is final. */
  points: Partial<
    Record<PlayerId, { total: number; kinds: GuessKind[] }>
  > | null;
  now: number;
}

export interface Push {
  key: string; // dedupe key, unique per game
  to: PlayerId[];
  title: string;
  body: string;
  url: string;
  /** Other keys this push makes redundant (marked as sent too). */
  covers?: string[];
}

/** The first "your turn" of a game day goes out at 5:00 PM Toronto time (earlier only for a matinee). */
export const FIRST_ALERT_HOUR = 17;

/** UTC ms of `hour`:00 in Toronto on the Toronto calendar day of `iso`. */
export function torontoHourOn(iso: string, hour: number): number {
  const d = new Date(iso);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  const guess = Date.UTC(+parts.year, +parts.month - 1, +parts.day, hour);
  // Toronto's offset from UTC at that moment (handles daylight saving).
  const tz = new Date(new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour12: false, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).format(guess) + " UTC");
  return guess - (tz.getTime() - guess);
}

export function firstAlertAt(startIso: string): number {
  return Math.min(torontoHourOn(startIso, FIRST_ALERT_HOUR), Date.parse(startIso) - 2 * 3600_000);
}

const name = (id: PlayerId) => PLAYERS.find((p) => p.id === id)?.name ?? id;
const ALL = PLAYERS.map((p) => p.id) as PlayerId[];

export function planPushes(i: PlanInput): Push[] {
  const s = i.snap;
  const L = leafs(s);
  const O = opponent(s);
  const url = `/game/${s.id}`;
  const matchup = `${s.leafsHome ? "vs" : "@"} ${O.place || O.abbrev}`;
  const out: Push[] = [];

  if (isFinal(s.state)) {
    if (!i.points) return out;
    const lp =
      s.lastPeriodType && s.lastPeriodType !== "REG"
        ? ` (${s.lastPeriodType})`
        : "";
    const won = (L.score ?? 0) > (O.score ?? 0);
    const title = `Final: Leafs ${L.score}-${O.score} ${O.name || O.abbrev}${lp}`;
    for (const p of ALL) {
      const pts = i.points[p];
      const body = pts?.total
        ? `You got +${pts.total} point${pts.total > 1 ? "s" : ""} (${pts.kinds.map((k) => KIND_LABEL[k]).join(", ")})! Tap to celebrate.`
        : won
          ? "Leafs win! No points for you this time."
          : "No points for you this time.";
      out.push({ key: `final:${p}`, to: [p], title, body, url });
    }
    return out;
  }

  // 1st period score: your turn, then reminders 15 and 5 minutes before puck drop.
  const pre = i.turn.pre;
  if (i.windows.pre === "open" && pre) {
    const mins = (Date.parse(s.startTimeUTC) - i.now) / 60000;
    const prev = i.order[i.order.indexOf(pre) - 1];
    const prevDone = prev && i.done.pre.includes(prev);
    if (mins <= 5) {
      out.push({
        key: `remind5:pre:${pre}`,
        to: [pre],
        title: "5 minutes to puck drop!",
        body: `Lock in your 1st period score now ${matchup}. Everyone's waiting on you.`,
        url,
        covers: [`remind15:pre:${pre}`, `turn:pre:${pre}`, `gameday:pre:${pre}`],
      });
    } else if (mins <= 15) {
      out.push({
        key: `remind15:pre:${pre}`,
        to: [pre],
        title: "15 minutes to puck drop",
        body: `It's your turn to lock in your 1st period score ${matchup}.`,
        url,
        covers: [`turn:pre:${pre}`, `gameday:pre:${pre}`],
      });
    } else if (prevDone || i.now >= firstAlertAt(s.startTimeUTC)) {
      // First person: 5 PM on game day. Everyone after: as soon as the person before them locks in.
      out.push({
        key: prevDone ? `turn:pre:${pre}` : `gameday:pre:${pre}`,
        to: [pre],
        title: "Your turn: 1st period score",
        body: `${prevDone ? `${name(prev)} locked in. ` : ""}Make your pick for ${matchup}.`,
        url,
      });
    }
  }

  // 3rd period score (2nd intermission) and OT scorer: tell everyone the window opened, then each turn.
  const rounds: {
    kind: GuessKind;
    openTitle: string;
    turnTitle: string;
    what: string;
  }[] = [
    {
      kind: "int2",
      openTitle: "2nd period's over",
      turnTitle: "Your turn: 3rd period score",
      what: "3rd period score",
    },
    {
      kind: "ot",
      openTitle: "We're going to OT!",
      turnTitle: "Your turn: pick the OT scorer",
      what: "OT goal scorer",
    },
  ];
  for (const r of rounds) {
    if (i.windows[r.kind] !== "open") continue;
    const t = i.turn[r.kind];
    const score = `Leafs ${L.score ?? 0}-${O.score ?? 0} ${O.abbrev}`;
    if (t) {
      const first = i.done[r.kind].length === 0;
      out.push({
        key: `turn:${r.kind}:${t}`,
        to: [t],
        title: r.turnTitle,
        body: first
          ? `${score}. You're up first.`
          : `${score}. ${name(i.order[i.order.indexOf(t) - 1])} locked in, you're up.`,
        url,
      });
    }
    out.push({
      key: `open:${r.kind}`,
      to: ALL.filter((p) => p !== t && !i.done[r.kind].includes(p)),
      title: r.openTitle,
      body: `${score}. The ${r.what} is open${t ? `, ${name(t)} is up first` : ""}.`,
      url,
    });
  }
  return out;
}
