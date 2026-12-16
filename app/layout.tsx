import type { Metadata, Viewport } from "next";
import { Inter, Oswald } from "next/font/google";
import Link from "next/link";
import { currentPlayer } from "@/lib/auth";
import { playerName } from "@/lib/config";
import Tabs from "@/components/Tabs";
import "./globals.css";

const body = Inter({ subsets: ["latin"], variable: "--font-body" });
const display = Oswald({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-display" });

export const metadata: Metadata = {
  title: "Leafs Score Game",
  description: "Lucas, Connie and Marc's Maple Leafs final-score game",
  icons: { icon: "https://assets.nhle.com/logos/nhl/svg/TOR_light.svg" },
};
export const viewport: Viewport = { themeColor: "#00205b", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let me: string | null = null;
  try {
    me = await currentPlayer();
  } catch {
    /* database not configured yet; pages show the error */
  }
  return (
    <html lang="en" className={`${body.variable} ${display.variable}`}>
      <body>
        <header className="top">
          <div className="top-inner">
            <Link href="/" className="brand display">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="https://assets.nhle.com/logos/nhl/svg/TOR_light.svg" alt="" />
              <span>Leafs Score Game</span>
            </Link>
            <Link href="/login" className="who">
              {me ? `👤 ${playerName(me)}` : "Sign in"}
            </Link>
          </div>
          <Tabs />
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
