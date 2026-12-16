import { NextResponse } from "next/server";
import { vapid } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ key: (await vapid()).publicKey });
}
