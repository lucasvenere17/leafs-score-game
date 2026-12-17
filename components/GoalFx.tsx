"use client";
import { MAPLE_LEAF } from "./Jersey";

export interface GoalInfo {
  scorer: string;
  number: number | null;
  headshot: string | null;
  leafs: number;
  opp: number;
  oppAbbrev: string;
}

/** Arena-style goal celebration: goal light, flash, slammed GOAL letters, scorer card and the new score. */
export default function GoalFx({ g, onDone }: { g: GoalInfo; onDone?: () => void }) {
  const [first, ...rest] = g.scorer.split(" ");
  return (
    <div className="gfx" aria-live="polite" onClick={onDone}>
      <div className="gfx-beams" />
      <div className="gfx-light" />
      <div className="gfx-flash" />
      <div className="gfx-burst">
        {Array.from({ length: 22 }, (_, i) => (
          <span key={i} style={{ ["--a" as string]: `${(i * 360) / 22}deg`, ["--d" as string]: `${0.1 + (i % 4) * 0.05}s` }} />
        ))}
      </div>
      {Array.from({ length: 16 }, (_, i) => (
        <svg
          key={i}
          className="gfx-leaf"
          viewBox="0 0 100 100"
          style={{ ["--x" as string]: `${((i * 37) % 200) - 100}vw`, ["--y" as string]: `${-18 - ((i * 13) % 30)}vh`, ["--s" as string]: `${0.7 + ((i * 7) % 6) / 10}`, ["--r" as string]: `${(i % 2 ? 1 : -1) * (300 + i * 40)}deg`, animationDelay: `${0.25 + (i % 5) * 0.08}s` }}
        >
          <path fill={i % 3 ? "#fff" : "#ffd84d"} d={MAPLE_LEAF} />
        </svg>
      ))}
      <div className="gfx-stage">
        <div className="gfx-stripe" />
        <h1 className="gfx-word">
          {"GOAL!".split("").map((c, i) => (
            <span key={i} style={{ animationDelay: `${0.12 + i * 0.07}s` }}>
              {c}
            </span>
          ))}
        </h1>
        <div className="gfx-card">
          {g.headshot ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={g.headshot} alt="" />
          ) : (
            <div className="gfx-num">{g.number ?? ""}</div>
          )}
          <div>
            <small>{g.number != null ? `#${g.number} · ` : ""}Toronto scores</small>
            <b>
              {first} <em>{rest.join(" ")}</em>
            </b>
          </div>
        </div>
        <div className="gfx-score">
          <span>TOR</span>
          <span className="gfx-flip">
            <i>{g.leafs - 1}</i>
            <i>{g.leafs}</i>
          </span>
          <span className="gfx-dash">–</span>
          <span>{g.opp}</span>
          <span>{g.oppAbbrev}</span>
        </div>
        <div className="gfx-glg">GO LEAFS GO</div>
      </div>
    </div>
  );
}
