import GamePage from "@/components/GamePage";
import { getSchedule } from "@/lib/nhl";
import { pickFeaturedGame } from "@/lib/pick";

export const dynamic = "force-dynamic";

export default async function Home() {
  const game = pickFeaturedGame(await getSchedule());
  if (!game)
    return (
      <div className="card">
        <h2>No games scheduled</h2>
        <p className="muted">Check back when the next season&apos;s schedule is out.</p>
      </div>
    );
  return <GamePage gameId={game.id} />;
}
