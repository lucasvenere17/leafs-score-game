import GamePage from "@/components/GamePage";

export const dynamic = "force-dynamic";

export default async function Game({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GamePage gameId={Number(id)} />;
}
