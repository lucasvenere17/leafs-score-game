// Web push: VAPID keys, subscriptions per player, and the notification "tick".
import { generateVAPIDKeys, sendNotification } from "web-push";
import { PLAYERS, type PlayerId } from "./config.ts";
import { getGameView } from "./game.ts";
import { getSchedule, isFinal, isLive } from "./nhl.ts";
import { planPushes, type Push } from "./notify-rules.ts";
import { KINDS, type GuessKind } from "./rules.ts";
import { getStore } from "./store.ts";

export interface PushSub {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}
interface Vapid {
  publicKey: string;
  privateKey: string;
}

/** VAPID keys live in the database, made on first use, so there's nothing to set up on Vercel. */
export async function vapid(): Promise<Vapid> {
  const env = process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY;
  if (env)
    return {
      publicKey: process.env.VAPID_PUBLIC_KEY!,
      privateKey: process.env.VAPID_PRIVATE_KEY!,
    };
  const store = getStore();
  const have = await store.get<Vapid>("vapid");
  if (have) return have;
  const made = generateVAPIDKeys();
  await store.set("vapid", made);
  return made;
}

const subsKey = (p: PlayerId) => `push:${p}`;

export async function subscriptions(p: PlayerId): Promise<PushSub[]> {
  return (await getStore().get<PushSub[]>(subsKey(p))) ?? [];
}
export async function addSubscription(p: PlayerId, sub: PushSub) {
  const subs = (await subscriptions(p)).filter(
    (s) => s.endpoint !== sub.endpoint,
  );
  await getStore().set(subsKey(p), [...subs, sub].slice(-6));
}
export async function removeSubscription(p: PlayerId, endpoint: string) {
  await getStore().set(
    subsKey(p),
    (await subscriptions(p)).filter((s) => s.endpoint !== endpoint),
  );
}

const SUBJECT = "https://leafs-score-game.vercel.app";

export async function sendTo(
  p: PlayerId,
  msg: { title: string; body: string; url: string; tag?: string },
) {
  const keys = await vapid();
  let sent = 0;
  for (const sub of await subscriptions(p)) {
    try {
      await sendNotification(sub, JSON.stringify(msg), {
        TTL: 60 * 60,
        urgency: "high",
        vapidDetails: {
          subject: SUBJECT,
          publicKey: keys.publicKey,
          privateKey: keys.privateKey,
        },
      });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410)
        await removeSubscription(p, sub.endpoint); // phone unsubscribed
      else console.error("push failed", p, code, (e as Error).message);
    }
  }
  return sent;
}

/** Games worth checking: live now, the next one up, and anything that finished in the last day. */
async function gamesToCheck(now: number): Promise<number[]> {
  // Don't announce games that ended before notifications existed.
  const store = getStore();
  let since = await store.get<number>("notify:since");
  if (!since) await store.set("notify:since", (since = now));
  const sched = (await getSchedule())
    .filter((g) => g.gameType === 2)
    .sort((a, b) => a.startTimeUTC.localeCompare(b.startTimeUTC));
  const ids = new Set<number>();
  for (const g of sched) if (isLive(g.state)) ids.add(g.id);
  const next = sched.find((g) => !isFinal(g.state) && !isLive(g.state));
  if (next) ids.add(next.id);
  for (const g of sched)
    if (
      isFinal(g.state) &&
      now - Date.parse(g.startTimeUTC) < 24 * 3600_000 &&
      Date.parse(g.startTimeUTC) > since - 5 * 3600_000
    )
      ids.add(g.id);
  return [...ids];
}

async function sentKeys(gameId: number) {
  return new Set(await getStore().smembers(`notified:${gameId}`));
}

export async function checkGame(
  gameId: number,
  now = Date.now(),
): Promise<Push[]> {
  const view = await getGameView(gameId, null);
  if (view.snap.id !== gameId) return [];
  const done = Object.fromEntries(
    KINDS.map((k) => [
      k,
      view.lines.filter((l) => l.guesses[k]).map((l) => l.player),
    ]),
  ) as Record<GuessKind, PlayerId[]>;
  const points = view.result
    ? Object.fromEntries(
        view.lines.map((l) => [
          l.player,
          {
            total: l.total,
            kinds: KINDS.filter((k) => (l.points[k] ?? 0) > 0),
          },
        ]),
      )
    : null;
  const plan = planPushes({
    snap: view.snap,
    windows: view.windows,
    turn: view.turn,
    order: view.order,
    done,
    points,
    now,
  });
  const already = await sentKeys(gameId);
  const store = getStore();
  const fresh = plan.filter((p) => !already.has(p.key));
  const sentNow: Push[] = [];
  for (const p of fresh) {
    // A one-person push waits until that person has turned notifications on (e.g. "your turn").
    if (p.to.length === 1 && (await subscriptions(p.to[0])).length === 0) continue;
    // Mark first so two ticks at once don't double up.
    for (const k of [p.key, ...(p.covers ?? [])]) await store.sadd(`notified:${gameId}`, k);
    for (const to of p.to) await sendTo(to, { title: p.title, body: p.body, url: p.url, tag: `${gameId}:${p.key}` });
    sentNow.push(p);
  }
  return sentNow;
}

/** Run every minute (cron) and whenever someone has the app open. Throttled. */
export async function tick(opts: { force?: boolean } = {}) {
  const store = getStore();
  const now = Date.now();
  if (!opts.force) {
    const last = (await store.get<number>("tick:last")) ?? 0;
    if (now - last < 20_000) return { skipped: true, sent: [] as string[] };
  }
  await store.set("tick:last", now);
  const sent: string[] = [];
  for (const id of await gamesToCheck(now)) {
    try {
      for (const p of await checkGame(id, now))
        sent.push(`${id} ${p.key} -> ${p.to.join(",")}`);
    } catch (e) {
      console.error("notify tick failed for", id, (e as Error).message);
    }
  }
  return { skipped: false, sent };
}

export const ALL_PLAYERS = PLAYERS.map((p) => p.id);
