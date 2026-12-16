import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth";
import { playerName } from "@/lib/config";
import { sendTo } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function POST() {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const sent = await sendTo(me, { title: "Go Leafs Go! 🍁", body: `Notifications are on, ${playerName(me)}. You'll hear from us when it's your turn.`, url: "/" });
  return NextResponse.json({ ok: sent > 0, sent });
}
