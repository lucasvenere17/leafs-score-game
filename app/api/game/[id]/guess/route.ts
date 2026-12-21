import { after, NextResponse } from "next/server";
import { tick } from "@/lib/push";
import { currentPlayer } from "@/lib/auth";
import { ADMIN, isPlayer, playerName } from "@/lib/config";
import { getGuesses, getStarter, roundOf, saveGuess } from "@/lib/game";
import { getGame, isFinal } from "@/lib/nhl";
import { KINDS, TIE_MESSAGE, turnOrder, turnProblem, whoseTurn, windowStatus, type Guess, type GuessKind } from "@/lib/rules";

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
  const final = isFinal(snap.state);
  const at = new Date().toISOString();

  // Skip someone who's holding up the turn order.
  if (body.skip) {
    if (final || windowStatus(kind, snap) !== "open") return bad("This guess window is closed.", 409);
    const order = turnOrder(await getStarter(gameId));
    const turn = whoseTurn(order, roundOf(await getGuesses(gameId), kind));
    if (!turn || turn !== body.skip) return bad("It's not their turn any more.", 409);
    if (turn === me) return bad("It's your turn. Make your guess instead.");
    await saveGuess(gameId, turn, kind, { skipped: true, skippedBy: me, at });
    after(() => tick({ force: true }).catch(() => {}));
    return NextResponse.json({ ok: true, message: `Skipped ${playerName(turn)}.` });
  }

  // On a finished game, only the admin can enter (backfill) guesses, for anyone.
  const player = body.player ?? me;
  if (!isPlayer(player)) return bad("Unknown player.");
  // Admin override: enter or fix anyone's guess at any time (late family members, corrections).
  const admin = me === ADMIN && !!body.backfill;
  if (admin) {
    // no window or turn checks
  } else if (final) {
    return bad("This game is over.", 409);
  } else {
    if (player !== me) return bad("You can only guess for yourself.", 403);
    if (windowStatus(kind, snap) !== "open") return bad("This guess window is closed.", 409);
  }

  let guess: Guess;
  const enteredBy = admin ? me : undefined;
  if (kind === "ot") {
    const p = snap.roster.find((r) => r.playerId === Number(body.playerId));
    if (!p) return bad("Pick a player from tonight's lineup.");
    guess = { playerId: p.playerId, playerName: p.name, teamAbbrev: p.teamAbbrev, at, enteredBy };
  } else {
    if (!goals(body.leafs) || !goals(body.opp)) return bad("Enter a score for both teams.");
    if (body.leafs === body.opp) return bad(TIE_MESSAGE);
    guess = { leafs: body.leafs, opp: body.opp, at, enteredBy };
  }

  if (!admin) {
    const order = turnOrder(await getStarter(gameId));
    const problem = turnProblem(kind, player, guess, order, roundOf(await getGuesses(gameId), kind));
    if (problem) return bad(problem, 409);
  }
  await saveGuess(gameId, player, kind, guess);
  after(() => tick({ force: true }).catch(() => {})); // tell the next person it's their turn
  return NextResponse.json({ ok: true });
}
