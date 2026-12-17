import { test } from "node:test";
import assert from "node:assert/strict";
import type { GameSnapshot } from "../lib/nhl.ts";
import { firstAlertAt, planPushes, torontoHourOn, type PlanInput } from "../lib/notify-rules.ts";
import { windowStatus, KINDS } from "../lib/rules.ts";

const team = (abbrev: string, score: number | null) => ({ id: 1, abbrev, name: abbrev === "TOR" ? "Maple Leafs" : "Devils", place: abbrev === "TOR" ? "Toronto" : "New Jersey", logo: "", score, sog: null });
const START = Date.parse("2026-12-18T00:00:00Z");
function input(p: Partial<GameSnapshot> & { tor?: number; opp?: number }, extra: Partial<PlanInput> = {}): PlanInput {
  const snap: GameSnapshot = {
    id: 36, venue: "", gameType: 2, startTimeUTC: new Date(START).toISOString(), state: "FUT", period: 0, periodType: "REG",
    inIntermission: false, timeRemaining: "20:00", secondsRemaining: 1200,
    home: team("TOR", p.tor ?? 0), away: team("NJD", p.opp ?? 0), leafsHome: true, goals: [], lastPeriodType: null, roster: [], fetchedAt: "", ...p,
  };
  const windows = Object.fromEntries(KINDS.map((k) => [k, windowStatus(k, snap)])) as PlanInput["windows"];
  return {
    snap, windows, order: ["connie", "marc", "lucas"],
    turn: { pre: "connie", int2: "connie", ot: "connie" },
    done: { pre: [], int2: [], ot: [] }, points: null, now: START - 3 * 3600_000, ...extra,
  };
}
const keys = (i: PlanInput) => planPushes(i).map((p) => `${p.key}>${p.to.join(",")}`);

test("1st period: your turn, then 15 and 5 minute reminders", () => {
  // 7 PM game: the first person hears at 5 PM Toronto, not before.
  assert.deepEqual(keys(input({})), []);
  assert.deepEqual(keys(input({}, { now: START - 2 * 3600_000 })), ["gameday:pre:connie>connie"]);
  const marc = { turn: { pre: "marc", int2: null, ot: null }, done: { pre: ["connie"], int2: [], ot: [] } } as Partial<PlanInput>;
  const p = planPushes(input({}, marc));
  assert.equal(p[0].key, "turn:pre:marc");
  assert.match(p[0].body, /Connie locked in/);
  assert.deepEqual(keys(input({}, { ...marc, now: START - 14 * 60000 })), ["remind15:pre:marc>marc"]);
  assert.deepEqual(keys(input({}, { ...marc, now: START - 4 * 60000 })), ["remind5:pre:marc>marc"]);
  assert.deepEqual(keys(input({}, { turn: { pre: null, int2: null, ot: null } })), []);
});

test("3rd period score opens at the 2nd intermission", () => {
  const i = input({ state: "LIVE", period: 2, inIntermission: true, tor: 2, opp: 1 });
  assert.deepEqual(keys(i), ["turn:int2:connie>connie", "open:int2>lucas,marc"]);
  assert.match(planPushes(i)[1].body, /Leafs 2-1 NJD/);
});

test("OT scorer opens when the 3rd ends tied", () => {
  const i = input({ state: "LIVE", period: 3, inIntermission: true, tor: 2, opp: 2 }, { turn: { pre: null, int2: null, ot: "marc" } });
  assert.deepEqual(keys(i), ["turn:ot:marc>marc", "open:ot>lucas,connie"]);
});

test("final: score and your points", () => {
  const i = input({ state: "OFF", tor: 4, opp: 2 }, { points: { lucas: { total: 3, kinds: ["pre"] }, connie: { total: 0, kinds: [] } } });
  const p = planPushes(i);
  assert.equal(p.length, 3);
  assert.equal(p[0].title, "Final: Leafs 4-2 Devils");
  assert.match(p.find((x) => x.key === "final:lucas")!.body, /\+3 points/);
  assert.match(p.find((x) => x.key === "final:connie")!.body, /No points/);
});

test("game-day alert time is 5 PM Toronto (earlier for matinees)", () => {
  assert.equal(new Date(torontoHourOn("2026-12-18T00:00:00Z", 17)).toISOString(), "2026-12-17T22:00:00.000Z"); // EST
  assert.equal(new Date(torontoHourOn("2026-10-10T23:00:00Z", 17)).toISOString(), "2026-10-10T21:00:00.000Z"); // EDT
  assert.equal(new Date(firstAlertAt("2026-12-19T18:00:00Z")).toISOString(), "2026-12-19T16:00:00.000Z"); // 1 PM game -> 11 AM
});
