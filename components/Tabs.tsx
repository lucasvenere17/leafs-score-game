"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Tonight" },
  { href: "/schedule", label: "Schedule" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/standings", label: "NHL Standings" },
  { href: "/media", label: "Media" },
];

export default function Tabs() {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" || path.startsWith("/game") : path.startsWith(href) || (href === "/leaderboard" && path.startsWith("/history")));
  return (
    <nav className="tabs">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} className={active(t.href) ? "on" : ""}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
