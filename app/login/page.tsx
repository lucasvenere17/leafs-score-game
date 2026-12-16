import { currentPlayer, hasPin } from "@/lib/auth";
import { PLAYERS } from "@/lib/config";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const me = await currentPlayer();
  const pins = Object.fromEntries(await Promise.all(PLAYERS.map(async (p) => [p.id, await hasPin(p.id)])));
  return <LoginForm me={me} hasPin={pins} next={next?.startsWith("/") ? next : "/"} />;
}
