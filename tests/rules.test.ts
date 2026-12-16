import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePlayByPlay, type GameSnapshot } from "../lib/nhl.ts";
import { pointsFor, toFinalResult, windowStatus } from "../lib/rules.ts";
import { pickFeaturedGame } from "../lib/pick.ts";

const team = (abbrev: string, score: number | null) => ({ id: abbrev === "TOR" ? 10 : 1, abbrev, name: "", place: "", logo: "", score, sog: null });

function snap(p: Partial<GameSnapshot> & { tor?: number; opp?: number }): GameSnapshot {
  return {
    id: 1, venue: "", gameType: 2, startTimeUTC: "2026-12-16T00:00:00Z", state: "LIVE", period: 1, periodType: "REG",
    inIntermission: false, timeRemaining: "10:00", secondsRemaining: 600,
    home: team("TOR", p.tor ?? 0), away: team("BOS", p.opp ?? 0), leafsHome: true, goals: [],
    lastPeriodType: null, roster: [], fetchedAt: "", ...p,
  };
}
const otGoal = (playerId: number) => ({ period: 4, periodType: "OT", time: "02:10", playerId, name: `P${playerId}`, teamAbbrev: "TOR" });

test("pre-game window is open only before puck drop", () => {
  assert.equal(windowStatus("pre", snap({ state: "FUT" })), "open");
  assert.equal(windowStatus("pre", snap({ state: "PRE" })), "open");
  assert.equal(windowStatus("pre", snap({ state: "LIVE" })), "locked");
  assert.equal(windowStatus("pre", snap({ state: "OFF" })), "locked");
});

test("2nd intermission window opens only in the 2nd intermission", () => {
  assert.equal(windowStatus("int2", snap({ state: "FUT" })), "upcoming");
  assert.equal(windowStatus("int2", snap({ period: 1, inIntermission: true })), "upcoming");
  assert.equal(windowStatus("int2", snap({ period: 2 })), "upcoming");
  assert.equal(windowStatus("int2", snap({ period: 2, inIntermission: true })), "open");
  assert.equal(windowStatus("int2", snap({ period: 3 })), "locked");
  assert.equal(windowStatus("int2", snap({ state: "OFF", period: 3 })), "locked");
});

test("OT scorer window", () => {
  assert.equal(windowStatus("ot", snap({ period: 2 })), "upcoming");
  assert.equal(windowStatus("ot", snap({ period: 3, secondsRemaining: 300 })), "upcoming");
  assert.equal(windowStatus("ot", snap({ period: 3, inIntermission: true, tor: 2, opp: 2 })), "open");
  assert.equal(windowStatus("ot", snap({ period: 3, secondsRemaining: 0, tor: 2, opp: 2 })), "open");
  assert.equal(windowStatus("ot", snap({ period: 4, periodType: "OT", secondsRemaining: 300, tor: 2, opp: 2 })), "open");
  assert.equal(windowStatus("ot", snap({ period: 4, periodType: "OT", secondsRemaining: 250, tor: 2, opp: 2 })), "open");
  assert.equal(windowStatus("ot", snap({ period: 4, periodType: "OT", secondsRemaining: 200, tor: 2, opp: 2 })), "locked");
  assert.equal(windowStatus("ot", snap({ period: 4, periodType: "OT", secondsRemaining: 290, tor: 3, opp: 2, goals: [otGoal(5)] })), "locked");
  assert.equal(windowStatus("ot", snap({ period: 5, periodType: "SO" })), "locked");
  assert.equal(windowStatus("ot", snap({ state: "OFF", lastPeriodType: "REG" })), "na");
  assert.equal(windowStatus("ot", snap({ state: "OFF", lastPeriodType: "SO" })), "locked");
});

test("scoring: exact pre-game 3, exact 2nd int 1", () => {
  const r = toFinalResult(snap({ state: "OFF", tor: 4, opp: 2, lastPeriodType: "REG" }));
  assert.equal(pointsFor("pre", { leafs: 4, opp: 2, at: "" }, r), 3);
  assert.equal(pointsFor("pre", { leafs: 2, opp: 4, at: "" }, r), 0);
  assert.equal(pointsFor("int2", { leafs: 4, opp: 2, at: "" }, r), 1);
  assert.equal(pointsFor("int2", { leafs: 4, opp: 3, at: "" }, r), 0);
  assert.equal(pointsFor("pre", undefined, r), 0);
});

test("scoring uses Leafs-first orientation when Leafs are away", () => {
  const g = snap({ state: "OFF", lastPeriodType: "REG" });
  g.home = team("BOS", 1); g.away = team("TOR", 5); g.leafsHome = false;
  const r = toFinalResult(g);
  assert.equal(pointsFor("pre", { leafs: 5, opp: 1, at: "" }, r), 3);
});

test("shootout: score judged on official final, no scorer point", () => {
  const r = toFinalResult(snap({ state: "OFF", tor: 3, opp: 2, lastPeriodType: "SO" }));
  assert.equal(pointsFor("pre", { leafs: 3, opp: 2, at: "" }, r), 3);
  assert.equal(pointsFor("int2", { leafs: 3, opp: 2, at: "" }, r), 1);
  assert.equal(pointsFor("ot", { playerId: 5, playerName: "", teamAbbrev: "TOR", at: "" }, r), 0);
});

test("OT scorer from either team earns 1", () => {
  const g = snap({ state: "OFF", tor: 2, opp: 3, lastPeriodType: "OT", goals: [{ ...otGoal(77), teamAbbrev: "BOS" }] });
  const r = toFinalResult(g);
  assert.equal(pointsFor("ot", { playerId: 77, playerName: "", teamAbbrev: "BOS", at: "" }, r), 1);
  assert.equal(pointsFor("ot", { playerId: 34, playerName: "", teamAbbrev: "TOR", at: "" }, r), 0);
});

test("parses a real NHL play-by-play response", () => {
  const s = parsePlayByPlay(JSON.parse(readFileSync(new URL("./fixtures/pbp-2025020001.json", import.meta.url), "utf8")));
  assert.equal(s.state, "OFF");
  assert.equal(s.home.abbrev, "FLA");
  assert.equal(s.home.score, 3);
  assert.equal(s.away.score, 2);
  assert.equal(s.goals.length, 5);
  assert.ok(s.goals.every((g) => g.name && !g.name.startsWith("#")));
  assert.ok(s.roster.length >= 20);
  assert.equal(s.lastPeriodType, "REG");
});

test("featured game: live beats everything, then last night's result, then next game", () => {
  const mk = (id: number, start: string, state: string) =>
    ({ id, startTimeUTC: start, state, gameType: 2 }) as never;
  const now = Date.parse("2026-12-16T04:00:00Z");
  const done = mk(1, "2026-12-16T00:00:00Z", "OFF");
  const next = mk(2, "2026-12-18T00:00:00Z", "FUT");
  assert.equal(pickFeaturedGame([done, next], now)!.id, 1);
  assert.equal(pickFeaturedGame([done, next], Date.parse("2026-12-16T20:00:00Z"))!.id, 2);
  assert.equal(pickFeaturedGame([done, mk(3, "2026-12-16T01:00:00Z", "LIVE"), next], now)!.id, 3);
});

import { starterFor, turnOrder, turnProblem, whoseTurn } from "../lib/rules.ts";

test("turn order keeps Lucas, Connie, Marc order from the starter", () => {
  assert.deepEqual(turnOrder("lucas"), ["lucas", "connie", "marc"]);
  assert.deepEqual(turnOrder("connie"), ["connie", "marc", "lucas"]);
  assert.deepEqual(turnOrder("marc"), ["marc", "lucas", "connie"]);
});

test("starter rotates one place per game from the anchor", () => {
  assert.equal(starterFor(5, 5, "connie"), "connie");
  assert.equal(starterFor(6, 5, "connie"), "marc");
  assert.equal(starterFor(7, 5, "connie"), "lucas");
  assert.equal(starterFor(4, 5, "connie"), "lucas");
});

test("strict turns, no duplicates in a round, skips count as a turn", () => {
  const order = turnOrder("connie");
  const g = (leafs: number, opp: number) => ({ leafs, opp, at: "" });
  assert.equal(whoseTurn(order, {}), "connie");
  assert.match(turnProblem("pre", "marc", g(3, 2), order, {})!, /Connie guesses first/);
  assert.equal(turnProblem("pre", "connie", g(3, 2), order, {}), null);
  const round = { connie: g(3, 2) };
  assert.match(turnProblem("pre", "marc", g(3, 2), order, round)!, /Connie already took/);
  assert.equal(turnProblem("pre", "marc", g(4, 2), order, round), null);
  const skipped = { connie: g(3, 2), marc: { skipped: true as const, skippedBy: "lucas", at: "" } };
  assert.equal(whoseTurn(order, skipped), "lucas");
  assert.equal(turnProblem("pre", "lucas", g(4, 2), order, skipped), null);
  // Once submitted, a guess is locked in, even before the next person goes
  assert.match(turnProblem("pre", "connie", g(5, 2), order, { connie: g(3, 2) })!, /locked in/);
});

test("OT picks can't repeat a player", () => {
  const order = turnOrder("lucas");
  const p = (playerId: number) => ({ playerId, playerName: "X", teamAbbrev: "TOR", at: "" });
  assert.match(turnProblem("ot", "connie", p(34), order, { lucas: p(34) })!, /already picked/);
  assert.equal(turnProblem("ot", "connie", p(88), order, { lucas: p(34) }), null);
});

import { kyperBourneStatus } from "../lib/showtime.ts";

test("Kyper & Bourne: weekdays 4-6 PM Toronto", () => {
  // Wed Dec 16 2026, 3:00 PM Toronto (20:00 UTC) -> starts 4 PM same day
  let s = kyperBourneStatus(Date.parse("2026-12-16T20:00:00Z"));
  assert.equal(s.live, false);
  assert.equal(new Date(s.start).toISOString(), "2026-12-16T21:00:00.000Z");
  // 5 PM -> live
  assert.equal(kyperBourneStatus(Date.parse("2026-12-16T22:00:00Z")).live, true);
  // Friday 7 PM -> next Monday 4 PM
  s = kyperBourneStatus(Date.parse("2026-12-19T00:00:00Z"));
  assert.equal(new Date(s.start).toISOString(), "2026-12-21T21:00:00.000Z");
  // Summer (EDT)
  s = kyperBourneStatus(Date.parse("2027-06-01T12:00:00Z"));
  assert.equal(new Date(s.start).toISOString(), "2027-06-01T20:00:00.000Z");
});

import { parseNewsRss, parseYouTubeRss } from "../lib/media.ts";
import { parseLineup } from "../lib/lineup.ts";

test("parses Google News and YouTube feeds", () => {
  const news = parseNewsRss(`<rss><channel><item><title>Matthews scores twice as Leafs beat Bruins - TSN</title><link>https://x/1</link><pubDate>Wed, 16 Dec 2026 03:00:00 GMT</pubDate><source url="https://tsn.ca">TSN</source></item></channel></rss>`);
  assert.equal(news[0].title, "Matthews scores twice as Leafs beat Bruins");
  assert.equal(news[0].source, "TSN");
  const vids = parseYouTubeRss(`<feed><entry><yt:videoId>abc123</yt:videoId><title>Craig Berube | Post Game &amp; Media</title><published>2026-12-16T04:00:00+00:00</published></entry></feed>`);
  assert.equal(vids[0].id, "abc123");
  assert.equal(vids[0].title, "Craig Berube | Post Game & Media");
});

test("parses Daily Faceoff line data", () => {
  const data = { props: { pageProps: { combinations: { updatedAt: "2026-12-16T17:00:00Z", players: [
    { name: "Matthew Knies", positionIdentifier: "lw", groupIdentifier: "f1" },
    { name: "Auston Matthews", positionIdentifier: "c", groupIdentifier: "f1" },
    { name: "William Nylander", positionIdentifier: "rw", groupIdentifier: "f1" },
    { name: "Morgan Rielly", positionIdentifier: "ld", groupIdentifier: "d1" },
    { name: "Chris Tanev", positionIdentifier: "rd", groupIdentifier: "d1" },
    { name: "Joseph Woll", positionIdentifier: "g", groupIdentifier: "g1" },
  ] } } } };
  const lu = parseLineup(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`)!;
  assert.deepEqual(lu.forwards[0].map((p) => p.name), ["Matthew Knies", "Auston Matthews", "William Nylander"]);
  assert.equal(lu.defense[0].length, 2);
  assert.equal(lu.goalies[0].name, "Joseph Woll");
  assert.equal(lu.updated, "2026-12-16T17:00:00Z");
  assert.equal(parseLineup("<html></html>"), null);
});

test("parsePlaylistPage reads the live item and past episodes", async () => {
  const { parsePlaylistPage } = await import("../lib/media.ts");
  const html =
    'x"playlistVideoRenderer":{"videoId":"Wf3hp4O2Q6E","title":{"runs":[{"text":"Real Kyper \\u0026 Bourne | December 16, 2026"}]},"thumbnailOverlays":[{"thumbnailOverlayTimeStatusRenderer":{"style":"LIVE"}}]}' +
    '"playlistVideoRenderer":{"videoId":"uVyqd_TkXdM","title":{"runs":[{"text":"Is Gavin McKenna Ready For More? | Real Kyper \\u0026 Bourne"}]},"lengthText":"1:59:26"}';
  const items = parsePlaylistPage(html);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], { id: "Wf3hp4O2Q6E", title: "Real Kyper & Bourne | December 16, 2026", live: true });
  assert.equal(items[1].live, false);
});

test("parseBingNewsRss unwraps links and builds thumbnails", async () => {
  const { parseBingNewsRss } = await import("../lib/media.ts");
  const xml = `<rss><channel><item><title>Wild rally late, nip Maple Leafs in OT</title><link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;url=https%3a%2f%2fwww.example.com%2fstory&amp;c=1</link><pubDate>Tue, 15 Dec 2026 15:25:00 GMT</pubDate><News:Source>Yardbarker on MSN</News:Source><News:Image>http://www.bing.com/th?id=ONUT.abc&amp;pid=News</News:Image></item></channel></rss>`;
  const [n] = parseBingNewsRss(xml);
  assert.equal(n.link, "https://www.example.com/story");
  assert.equal(n.source, "Yardbarker");
  assert.equal(n.image, "https://www.bing.com/th?id=ONUT.abc&pid=News&w=240&h=160&c=14");
});

test("channelIdFromPage picks the page owner, not a featured channel", async () => {
  const { channelIdFromPage } = await import("../lib/media.ts");
  const html = `..."channelId":"UCmarliesmarliesmarlies1"... "externalId":"UCleafsleafsleafsleafs12" ...`;
  assert.equal(channelIdFromPage(html), "UCleafsleafsleafsleafs12");
});
