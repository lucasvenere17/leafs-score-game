import { NextResponse } from "next/server";
import { currentPlayer, resetPin } from "@/lib/auth";
import { ADMIN, isPlayer } from "@/lib/config";

export async function POST(req: Request) {
  if ((await currentPlayer()) !== ADMIN) return NextResponse.json({ error: "Admin only." }, { status: 403 });
  const { player } = await req.json().catch(() => ({}));
  if (!isPlayer(player)) return NextResponse.json({ error: "Unknown player." }, { status: 400 });
  await resetPin(player);
  return NextResponse.json({ ok: true });
}
