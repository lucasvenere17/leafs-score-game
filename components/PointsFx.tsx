"use client";
import { useEffect, useState } from "react";
import { playerName } from "@/lib/config";
import type { Celebration } from "@/lib/celebrate";
import { FamilyAvatar, MAPLE_LEAF } from "./Jersey";
import ScoreLine from "./ScoreLine";

const CHEERS = ["Nailed it", "Called it", "Sniper", "Beauty", "What a call"];

/** Pops up the first time a player opens the app after earning points, however long after the game. */
export default function PointsFx({ me, demo }: { me: string; demo?: Celebration[] }) {
  const [queue, setQueue] = useState<Celebration[]>(demo ?? []);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (demo) return;
    fetch("/api/celebrate", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setQueue(j.items ?? []))
      .catch(() => {});
  }, [demo]);

  const c = queue[0];
  useEffect(() => {
    if (!c) return;
    setShown(0);
    const t = setInterval(() => setShown((n) => (n >= c.total ? (clearInterval(t), n) : n + 1)), 260);
    return () => clearInterval(t);
  }, [c]);
  if (!c) return null;

  const done = () => {
    if (!demo)
      fetch("/api/celebrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameIds: [c.gameId] }),
      }).catch(() => {});
    setQueue((q) => q.slice(1));
  };
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", weekday: "short", month: "short", day: "numeric" }).format(
    new Date(c.startTimeUTC),
  );
  return (
    <div className="ptsfx" role="dialog" aria-modal="true" key={c.gameId}>
      {Array.from({ length: 18 }, (_, i) => (
        <svg key={i} className="lf" viewBox="0 0 100 100" style={{ left: `${(i * 5.7 + 2) % 96}%`, animationDelay: `${-((i * 0.53) % 3)}s` }}>
          <path fill={i % 3 ? "#ffd84d" : "#fff"} d={MAPLE_LEAF} />
        </svg>
      ))}
      <div className="ptsfx-card">
        <div className="ptsfx-ring">
          <FamilyAvatar id={me} />
        </div>
        <div className="ptsfx-cheer">
          {CHEERS[c.gameId % CHEERS.length]}, {playerName(me)}!
        </div>
        <div className="ptsfx-num">+{shown}</div>
        <div className="ptsfx-unit">point{c.total > 1 ? "s" : ""}</div>
        <ul className="ptsfx-items">
          {c.items.map((it) => (
            <li key={it.kind}>
              <span>
                {it.label}
                {it.score ? (
                  <b>
                    {" · "}
                    <ScoreLine leafs={it.score.leafs} opp={it.score.opp} oppAbbrev={c.opp} />
                  </b>
                ) : (
                  it.guess && <b> · {it.guess}</b>
                )}
              </span>
              <em>+{it.pts}</em>
            </li>
          ))}
        </ul>
        <p className="ptsfx-game">
          {c.leafsHome ? "vs" : "@"} {c.opp} · {date} · Final{" "}
          {c.leafsScore != null ? (
            <ScoreLine leafs={c.leafsScore} opp={c.oppScore} oppAbbrev={c.opp} suffix={c.lastPeriodType !== "REG" ? c.lastPeriodType : undefined} />
          ) : (
            c.final
          )}
        </p>
        <button className="btn go" onClick={done}>
          {queue.length > 1 ? "Next ›" : "Let's go!"}
        </button>
      </div>
    </div>
  );
}
