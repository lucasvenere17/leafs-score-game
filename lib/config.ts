// Everything you might want to tweak lives here.

export const PLAYERS = [
  { id: "lucas", name: "Lucas" },
  { id: "connie", name: "Connie" },
  { id: "marc", name: "Marc" },
] as const;

/** Family photos in public/family. Anyone without one shows a jersey with their initial. */
export const PHOTOS: Partial<Record<string, string>> = {
  lucas: "/family/lucas.jpg",
  connie: "/family/connie.jpg",
  marc: "/family/marc.jpg",
};

export type PlayerId = (typeof PLAYERS)[number]["id"];

/** Can enter guesses for past games (backfill) and reset PINs. */
export const ADMIN: PlayerId = "lucas";

export const TEAM = "TOR";
export const TIME_ZONE = "America/Toronto";

export const POINTS = { pre: 3, int2: 1, ot: 1 } as const;

/** Hide guesses until the window locks. Off: the turn order needs everyone to see which scores are taken. */
export const HIDE_UNTIL_LOCK = false;

/**
 * The OT scorer window opens when regulation ends tied and stays open
 * for this many seconds of overtime play (regular-season OT breaks are short).
 */
export const OT_GRACE_SECONDS = 60;

export function playerName(id: string): string {
  return PLAYERS.find((p) => p.id === id)?.name ?? id;
}

export function isPlayer(id: unknown): id is PlayerId {
  return typeof id === "string" && PLAYERS.some((p) => p.id === id);
}

/** Known starting point for the guess-order rotation: game number (1 = season opener) and who went first. */
export const ROTATION_ANCHOR = { gameNumber: 35, player: "lucas" as PlayerId };

/** Media tab sources. */
export const MEDIA = {
  /** Google News search for Leafs stories (TSN, Sportsnet, NHL.com, Toronto Star and more). */
  newsQuery: '"Maple Leafs"',
  /** The Leafs' YouTube channel handle (pressers, practice availability, highlights). */
  leafsYouTube: "@TorontoMapleLeafs",
  /** Optional: set the channel id directly if the handle lookup ever fails. */
  leafsYouTubeChannelId: "",
  /** Real Kyper & Bourne: weekdays 4-6 PM Toronto time. */
  kyperBourne: {
    days: [1, 2, 3, 4, 5],
    startHour: 16,
    endHour: 18,
    // Sportsnet's "Real Kyper & Bourne" playlist. The live show sits at the top while on air.
    playlistId: "PLo12SYwt93STG3ZqvPlRPZ2gV-bUAUdZo",
    playlistUrl: "https://www.youtube.com/playlist?list=PLo12SYwt93STG3ZqvPlRPZ2gV-bUAUdZo",
  },
};
