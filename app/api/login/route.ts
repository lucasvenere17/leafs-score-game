import { NextResponse } from "next/server";
import { checkOrSetPin, startSession } from "@/lib/auth";
import { isPlayer } from "@/lib/config";

export async function POST(req: Request) {
  const { player, pin } = await req.json().catch(() => ({}));
  if (!isPlayer(player)) return NextResponse.json({ error: "Pick your name." }, { status: 400 });
  if (typeof pin !== "string" || !/^\d{4,8}$/.test(pin))
    return NextResponse.json({ error: "PIN must be 4 to 8 digits." }, { status: 400 });
  const r = await checkOrSetPin(player, pin);
  if (r === "wrong") return NextResponse.json({ error: "Wrong PIN." }, { status: 401 });
  await startSession(player);
  return NextResponse.json({ ok: true, created: r === "created" });
}
