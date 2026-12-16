"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "" },
  { href: "/schedule", label: "Schedule" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/standings", label: "NHL Standings" },
  { href: "/media", label: "Media" },
];

/** firstLabel: "Tonight" on game day, otherwise "Next game" (or "Last game" the morning after). */
export default function Tabs({ firstLabel = "Next game" }: { firstLabel?: string }) {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" || path.startsWith("/game") : path.startsWith(href) || (href === "/leaderboard" && path.startsWith("/history")));
  return (
    <nav className="tabs">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className={active(t.href) ? "on" : ""}>
          {t.href === "/" ? firstLabel : t.label}
        </Link>
      ))}
    </nav>
  );
}
