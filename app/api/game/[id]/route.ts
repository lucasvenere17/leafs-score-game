import { after, NextResponse } from "next/server";
import { tick } from "@/lib/push";
import { currentPlayer } from "@/lib/auth";
import { getGameView } from "@/lib/game";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  try {
    const me = await currentPlayer();
    const view = await getGameView(Number(id), me);
    after(() => tick().catch(() => {})); // anyone watching keeps notifications on time
    return NextResponse.json({ ...view, me });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
