import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth";
import { markSeen, unseenPoints } from "@/lib/celebrate";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ items: [] });
  return NextResponse.json({ items: await unseenPoints(me).catch(() => []) });
}

export async function POST(req: Request) {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { gameIds } = await req.json().catch(() => ({}));
  if (!Array.isArray(gameIds)) return NextResponse.json({ error: "gameIds required" }, { status: 400 });
  await markSeen(me, gameIds.map(Number).filter(Number.isFinite));
  return NextResponse.json({ ok: true });
}
