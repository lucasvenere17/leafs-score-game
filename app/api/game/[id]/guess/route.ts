import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth";
import { ADMIN, isPlayer } from "@/lib/config";
import { saveGuess } from "@/lib/game";
import { getGame, isFinal } from "@/lib/nhl";
import { KINDS, windowStatus, type Guess, type GuessKind } from "@/lib/rules";

export const dynamic = "force-dynamic";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const goals = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 20;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await currentPlayer();
  if (!me) return bad("Sign in first.", 401);
  const gameId = Number((await ctx.params).id);
  const body = await req.json().catch(() => ({}));
  const kind = body.kind as GuessKind;
  if (!KINDS.includes(kind)) return bad("Unknown guess type.");

  const snap = await getGame(gameId);
  if (snap.gameType !== 2) return bad("Only regular-season games count.");

  // On a finished game, only the admin can enter (backfill) guesses, for anyone.
  const final = isFinal(snap.state);
  const player = body.player ?? me;
  if (!isPlayer(player)) return bad("Unknown player.");
  if (final) {
    if (me !== ADMIN || !body.backfill) return bad("This game is over.", 409);
  } else {
    if (player !== me) return bad("You can only guess for yourself.", 403);
    if (windowStatus(kind, snap) !== "open") return bad("This guess window is closed.", 409);
  }

  let guess: Guess;
  const at = new Date().toISOString();
  const enteredBy = final ? me : undefined;
  if (kind === "ot") {
    const p = snap.roster.find((r) => r.playerId === Number(body.playerId));
    if (!p) return bad("Pick a player from tonight's lineup.");
    guess = { playerId: p.playerId, playerName: p.name, teamAbbrev: p.teamAbbrev, at, enteredBy };
  } else {
    if (!goals(body.leafs) || !goals(body.opp)) return bad("Enter a score for both teams.");
    guess = { leafs: body.leafs, opp: body.opp, at, enteredBy };
  }
  await saveGuess(gameId, player, kind, guess);
  return NextResponse.json({ ok: true });
}
