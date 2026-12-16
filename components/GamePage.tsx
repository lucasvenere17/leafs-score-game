import { currentPlayer } from "@/lib/auth";
import { getGameView } from "@/lib/game";
import GameLive from "./GameLive";

export default async function GamePage({ gameId }: { gameId: number }) {
  try {
    const me = await currentPlayer();
    const view = await getGameView(gameId, me);
    return <GameLive key={gameId} gameId={gameId} initial={{ ...view, me }} />;
  } catch (e) {
    return (
      <div className="card">
        <h2>Couldn&apos;t load this game</h2>
        <p className="err">{(e as Error).message}</p>
      </div>
    );
  }
}
