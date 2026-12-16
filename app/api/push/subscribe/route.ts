import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth";
import { addSubscription, removeSubscription, subscriptions, type PushSub } from "@/lib/push";

export const dynamic = "force-dynamic";

const ok = (s: unknown): s is PushSub => {
  const x = s as PushSub;
  return !!x && typeof x.endpoint === "string" && x.endpoint.startsWith("https://") && !!x.keys?.p256dh && !!x.keys?.auth;
};

/** Is this device (endpoint) subscribed? */
export async function GET(req: Request) {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ on: false });
  const endpoint = new URL(req.url).searchParams.get("endpoint");
  return NextResponse.json({ on: !!endpoint && (await subscriptions(me)).some((s) => s.endpoint === endpoint) });
}

export async function POST(req: Request) {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { subscription } = await req.json().catch(() => ({}));
  if (!ok(subscription)) return NextResponse.json({ error: "Bad subscription." }, { status: 400 });
  await addSubscription(me, { endpoint: subscription.endpoint, keys: subscription.keys });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { endpoint } = await req.json().catch(() => ({}));
  if (typeof endpoint === "string") await removeSubscription(me, endpoint);
  return NextResponse.json({ ok: true });
}
