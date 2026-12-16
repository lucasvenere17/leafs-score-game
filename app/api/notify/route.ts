import { NextResponse } from "next/server";
import { tick } from "@/lib/push";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Hit every minute by a free cron service (and by the app itself while someone has it open). */
export async function GET() {
  try {
    return NextResponse.json(await tick());
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
