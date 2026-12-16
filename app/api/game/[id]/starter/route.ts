import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth";
import { ADMIN, isPlayer } from "@/lib/config";
import { setStarter } from "@/lib/game";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if ((await currentPlayer()) !== ADMIN) return NextResponse.json({ error: "Admin only." }, { status: 403 });
  const { player } = await req.json().catch(() => ({}));
  if (!isPlayer(player)) return NextResponse.json({ error: "Unknown player." }, { status: 400 });
  await setStarter(Number((await ctx.params).id), player);
  return NextResponse.json({ ok: true });
}
