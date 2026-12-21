"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ADMIN, PLAYERS, POINTS, playerName, type PlayerId } from "@/lib/config";
import type { GameView } from "@/lib/game";
import { darkLogo, isFinal, isLive, leafs, opponent, type GameSnapshot, type RosterPlayer, type TeamSide } from "@/lib/nhl";
import { isSkip, KIND_LABEL, KINDS, sameGuess, type Guess, type GuessKind, type ScoreGuess, type ScorerGuess, type WindowStatus } from "@/lib/rules";
import { fmtDate, fmtTime, isToday, periodLabel } from "@/lib/format";
import { FamilyAvatar, Jersey } from "./Jersey";
import GoalFx, { type GoalInfo } from "./GoalFx";
import ScoreLine from "./ScoreLine";

type View = GameView & { me: PlayerId | null };
type Taken = { by: PlayerId; guess: Guess }[];

const fmtGuess = (k: GuessKind, g: Guess | "hidden" | undefined, oppAbbrev: string): React.ReactNode => {
  if (!g) return "—";
  if (g === "hidden") return "🔒 in";
  if (isSkip(g)) return "Skipped";
  if (k === "ot") return (g as ScorerGuess).playerName;
  const sg = g as ScoreGuess;
  return <ScoreLine leafs={sg.leafs} opp={sg.opp} oppAbbrev={oppAbbrev} />;
};

const WINDOW_TEXT: Record<GuessKind, Partial<Record<WindowStatus, string>>> = {
  pre: { open: "Guess the official final score. Open any time before puck drop. Once you submit, it’s locked in.", locked: "Locked at puck drop." },
  int2: {
    upcoming: "Opens at the 2nd intermission.",
    open: "Guess the final again. You can reuse a 1st period score. Once you submit, it’s locked in.",
    locked: "Locked.",
  },
  ot: {
    upcoming: "Opens only if it's tied after 60 minutes.",
    open: "We're going to OT! Pick the goal scorer, either team. Locks a minute into OT.",
    locked: "Locked.",
  },
};

async function postGuess(gameId: number, body: object) {
  const r = await fetch(`/api/game/${gameId}/guess`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Something went wrong.");
}

export default function GameLive({ gameId, initial }: { gameId: number; initial: View }) {
  const [view, setView] = useState<View>(initial);
  const [error, setError] = useState<string | null>(null);
  const [goal, setGoal] = useState<GoalInfo | null>(null);
  const prevLeafs = useRef<number | null>(leafs(initial.snap).score);
  const s = view.snap;
  const live = isLive(s.state);
  const final = isFinal(s.state);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch(`/api/game/${gameId}`, { cache: "no-store" });
      const j: View & { error?: string } = await r.json();
      if (!r.ok) throw new Error(j.error);
      const now = leafs(j.snap).score;
      if (prevLeafs.current != null && now != null && now > prevLeafs.current) {
        const L = leafs(j.snap);
        const O = opponent(j.snap);
        const g = [...j.snap.goals].reverse().find((x) => x.teamAbbrev === L.abbrev);
        const r = g ? j.snap.roster.find((p) => p.playerId === g.playerId) : undefined;
        setGoal({ scorer: g?.name ?? "", number: r?.number ?? null, headshot: r?.headshot || null, leafs: now, opp: O.score ?? 0, oppAbbrev: O.abbrev });
        setTimeout(() => setGoal(null), 5300);
      }
      prevLeafs.current = now;
      setView(j);
      setError(null);
    } catch (e) {
      setError(`Couldn't refresh: ${(e as Error).message}`);
    }
  }, [gameId]);

  useEffect(() => {
    if (final) return;
    const t = setInterval(refresh, live ? 10_000 : 20_000);
    const onVis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [final, live, refresh]);

  const mine = (k: GuessKind) => view.lines.find((l) => l.player === view.me)?.guesses[k] as Guess | undefined;

  return (
    <>
      <Hero view={view} />
      {error && <p className="err">{error}</p>}

      {!view.me && !final && (
        <div className="card">
          <Link href={`/login?next=/game/${gameId}`} className="btn go">
            Sign in to guess
          </Link>
        </div>
      )}

      {!final && <OrderCard view={view} />}

      {!final &&
        KINDS.map((k) => {
          const st = view.windows[k];
          if (k === "ot" && st === "na") return null;
          const my = mine(k);
          return (
            <div key={k} className={`card win ${st}`}>
              <div className="head">
                <h2>{KIND_LABEL[k]}</h2>
                <span className={`pill ${st}`}>
                  {st === "open" ? "Open" : st === "locked" ? "Locked" : "Not yet"} ·{" "}
                  <span className="pts">
                    {POINTS[k]} pt{POINTS[k] > 1 ? "s" : ""}
                  </span>
                </span>
              </div>
              <p className="muted sm" style={{ margin: "4px 0 0" }}>
                {WINDOW_TEXT[k][st]}
              </p>
              {st !== "upcoming" && <TurnBar view={view} kind={k} open={st === "open"} gameId={gameId} onSaved={refresh} />}
              {my && !isSkip(my) && (
                <p className="sm" style={{ margin: "0 0 8px" }}>
                  Your guess: <b>{fmtGuess(k, my, opponent(s).abbrev)}</b>
                </p>
              )}
              {st === "open" &&
                canPick(view, k) &&
                (k === "ot" ? (
                  <ScorerForm gameId={gameId} snap={s} taken={taken(view, k)} waitingFor={waitingFor(view, k)} onSaved={refresh} />
                ) : (
                  <ScoreForm gameId={gameId} kind={k} snap={s} taken={taken(view, k)} waitingFor={waitingFor(view, k)} onSaved={refresh} />
                ))}
            </div>
          );
        })}

      <div className="card">
        <h2>{final ? "Results" : isToday(s.startTimeUTC) ? "Tonight's guesses" : "Guesses"}</h2>
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th>1st</th>
              <th>3rd</th>
              <th>OT</th>
              {view.result && <th className="r">Pts</th>}
            </tr>
          </thead>
          <tbody>
            {view.order.map((p) => {
              const l = view.lines.find((x) => x.player === p)!;
              return (
                <tr key={p}>
                  <td>
                    <span className="fam">
                      <FamilyAvatar id={p} />
                      {playerName(p)}
                    </span>
                  </td>
                  {KINDS.map((k) => (
                    <td key={k} className={l.points[k] ? "hit" : ""}>
                      {l.guesses[k] ? fmtGuess(k, l.guesses[k], opponent(s).abbrev) : l.points[k] ? l.notes?.[k] || "✓" : "—"}
                      {l.points[k] ? ` +${l.points[k]}` : ""}
                    </td>
                  ))}
                  {view.result && (
                    <td className="r pts">
                      <b>{l.total}</b>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {view.result?.lastPeriodType === "OT" && view.result.otScorerName && (
          <p className="sm muted">OT winner: {view.result.otScorerName}</p>
        )}
        {view.result?.lastPeriodType === "SO" && (
          <p className="sm muted">Decided in a shootout: scores are judged on the official final, and nobody gets the OT scorer point.</p>
        )}
      </div>

      {view.me === ADMIN && <Backfill gameId={gameId} snap={s} final={final} onSaved={refresh} />}
      {goal !== null && <GoalFx g={goal} onDone={() => setGoal(null)} />}
    </>
  );
}

/* ---------- Game preview / scoreboard ---------- */

function Hero({ view }: { view: View }) {
  const s = view.snap;
  const live = isLive(s.state);
  const final = isFinal(s.state);
  const pre = !live && !final;
  const tag = pre ? (
    <span className="tag">{s.state === "PRE" ? "Warmups" : isToday(s.startTimeUTC) ? "Game night" : "Next game"}</span>
  ) : live ? (
    <span className="tag live">● Live</span>
  ) : (
    <span className="tag final">Final{s.lastPeriodType && s.lastPeriodType !== "REG" ? ` / ${s.lastPeriodType}` : ""}</span>
  );
  const rosterNum = new Map(s.roster.map((r) => [r.playerId, r.number]));
  return (
    <section className="hero">
      <div className="hero-top">
        {tag}
        <span>{s.venue}</span>
      </div>
      <div className="matchup">
        <Side t={s.away} rec={view.records[s.away.abbrev]} />
        {pre ? (
          <div className="vs">VS</div>
        ) : (
          <div className="big">
            <span>{s.away.score}</span>
            <i>-</i>
            <span>{s.home.score}</span>
          </div>
        )}
        <Side t={s.home} rec={view.records[s.home.abbrev]} />
      </div>
      {pre ? (
        <>
          <Countdown to={s.startTimeUTC} />
          <div className="meta">
            <span>
              {fmtDate(s.startTimeUTC)} · Puck drop {fmtTime(s.startTimeUTC)}
            </span>
          </div>
          <LineupBlock view={view} />
        </>
      ) : (
        <>
          <div className="clock">
            <span>
              {final
                ? "FINAL"
                : s.inIntermission
                  ? s.period >= 3 && s.periodType === "REG"
                    ? "END OF 3RD"
                    : `${periodLabel(s.period, s.periodType).toUpperCase()} INT`
                  : periodLabel(s.period, s.periodType).toUpperCase()}
            </span>
            {live && !s.inIntermission && <span>{s.timeRemaining}</span>}
          </div>
          <div className="sog">
            <span>SOG {s.away.sog ?? "–"}</span>
            <span>SOG {s.home.sog ?? "–"}</span>
          </div>
        </>
      )}
      {s.goals.length > 0 && (
        <div className="goals">
          {s.goals.map((g, i) => {
            const isLeafs = g.teamAbbrev === leafs(s).abbrev;
            return (
              <div className="goal" key={i}>
                <Jersey color={isLeafs ? "#00205b" : "#33415c"} stripe="#fff" text={String(rosterNum.get(g.playerId) ?? "")} />
                <span className="per">
                  {periodLabel(g.period, g.periodType)} {g.time}
                </span>
                <b>{g.name}</b>
                <span className="muted">{g.teamAbbrev}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function LineupBlock({ view }: { view: View }) {
  const s = view.snap;
  const us = leafs(s).abbrev;
  const official = s.roster.filter((r) => r.teamAbbrev === us);
  const confirmed = official.length >= 18;
  const lu = view.lineup;
  const mug = new Map([...(view.teamRoster ?? []), ...official].map((r) => [r.name.toLowerCase(), r]));
  const Card = ({ name, tag }: { name: string; tag?: string }) => {
    const r = mug.get(name.toLowerCase());
    const parts = name.split(" ");
    const last = parts.slice(1).join(" ") || name;
    return (
      <div className="lpc">
        {r?.headshot ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.headshot} alt="" loading="lazy" />
        ) : (
          <Jersey color="#00205b" stripe="#fff" text={r?.number ? String(r.number) : parts.map((w) => w[0]).join("")} />
        )}
        <span className="lpn">
          <small>
            {r?.number ? `#${r.number} ` : ""}
            {parts[0]}
          </small>
          {last}
        </span>
        {tag && <span className={`lptag ${tag.toLowerCase()}`}>{tag}</span>}
      </div>
    );
  };
  const Unit = ({ title, players }: { title: string; players: { name: string }[] }) => (
    <div className="lu-unit">
      <span className="ln">{title}</span>
      <span className="sm">{players.map((p) => p.name.split(" ").slice(1).join(" ") || p.name).join(" · ")}</span>
    </div>
  );
  if (!lu && !confirmed)
    return <p className="lineup-empty">Lineup shows here once it&apos;s out, usually after the morning skate.</p>;
  return (
    <details className="lineup">
      <summary>
        <span>
          {isToday(s.startTimeUTC) ? "Tonight\u2019s lineup" : "Lineup"} <span className="lu-chev">▾</span>
        </span>
        <span className={`tag ${confirmed ? "final" : ""}`}>{confirmed ? "Confirmed" : "Projected"}</span>
      </summary>
      <div className="lu-anim">
      {lu ? (
        <>
          <div className="lu-sec">Forwards</div>
          <div className="lu-head lu3">
            <span>LW</span>
            <span>C</span>
            <span>RW</span>
          </div>
          {lu.forwards.map((line, i) => (
            <div className="lu-row lu3" key={`f${i}`}>
              {line.map((p) => (
                <Card key={p.name} name={p.name} />
              ))}
            </div>
          ))}
          <div className="lu-sec">Defensive pairings</div>
          {lu.defense.map((pair, i) => (
            <div className="lu-row lu2" key={`d${i}`}>
              {pair.map((p) => (
                <Card key={p.name} name={p.name} />
              ))}
            </div>
          ))}
          {lu.goalies.length > 0 && (
            <>
              <div className="lu-sec">Goalies</div>
              <div className="lu-row lu2">
                {lu.goalies.slice(0, 2).map((g, i) => (
                  <Card key={g.name} name={g.name} tag={i === 0 ? "Starter" : "Backup"} />
                ))}
              </div>
            </>
          )}
          {(lu.powerPlay.length > 0 || lu.penaltyKill.length > 0 || lu.injuries.length > 0) && (
            <details className="lu-more">
              <summary>Special teams &amp; injuries</summary>
              {lu.powerPlay.map((u, i) => (
                <Unit key={`pp${i}`} title={`PP${i + 1}`} players={u} />
              ))}
              {lu.penaltyKill.map((u, i) => (
                <Unit key={`pk${i}`} title={`PK${i + 1}`} players={u} />
              ))}
              {lu.injuries.length > 0 && <Unit title="IR" players={lu.injuries} />}
            </details>
          )}
          <p className="sm muted" style={{ margin: "6px 0 0" }}>
            Lines from Daily Faceoff{lu.source ? ` (via ${lu.source})` : ""}
            {lu.updated ? `, updated ${fmtTime(lu.updated)}` : ""}.{confirmed ? " Game roster confirmed by the NHL." : ""}
          </p>
        </>
      ) : (
        (["Forwards", "Defense", "Goalies"] as const).map((sec) => (
          <div key={sec}>
            <div className="lu-sec">{sec}</div>
            <div className="lu-row lu3">
              {official
                .filter((r) => (sec === "Forwards" ? !["D", "G"].includes(r.pos) : r.pos === sec[0]))
                .map((r) => (
                  <Card key={r.playerId} name={r.name} />
                ))}
            </div>
          </div>
        ))
      )}
      </div>
    </details>
  );
}

function Side({ t, rec }: { t: TeamSide; rec?: string }) {
  return (
    <div className="side">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={darkLogo(t.logo)} alt={t.name} />
      <div className="nm">{t.name}</div>
      {rec && <div className="rec">{rec}</div>}
    </div>
  );
}

function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (now == null) return null;
  const ms = Math.max(0, Date.parse(to) - now);
  const d = Math.floor(ms / 864e5);
  const parts: [number, string][] =
    d > 0
      ? [
          [d, "days"],
          [Math.floor((ms % 864e5) / 36e5), "hrs"],
          [Math.floor((ms % 36e5) / 6e4), "min"],
        ]
      : [
          [Math.floor(ms / 36e5), "hrs"],
          [Math.floor((ms % 36e5) / 6e4), "min"],
          [Math.floor((ms % 6e4) / 1e3), "sec"],
        ];
  return (
    <div className="count">
      {parts.map(([v, l]) => (
        <div key={l}>
          <b>{String(v).padStart(2, "0")}</b>
          <small>{l}</small>
        </div>
      ))}
    </div>
  );
}


/* ---------- Turn order ---------- */

function taken(view: View, k: GuessKind): Taken {
  return view.lines
    .filter((l) => l.player !== view.me)
    .map((l) => ({ by: l.player, guess: l.guesses[k] }))
    .filter((t): t is { by: PlayerId; guess: Guess } => !!t.guess && t.guess !== "hidden" && !isSkip(t.guess));
}

/** Show the picker until you've guessed (a submitted guess is locked in). */
function canPick(view: View, k: GuessKind) {
  return !!view.me && !view.lines.find((l) => l.player === view.me)?.guesses[k];
}

/** Who you're still waiting on before you can lock in, or null if it's your turn. */
function waitingFor(view: View, k: GuessKind): PlayerId | null {
  const t = view.turn[k];
  return t && t !== view.me ? t : null;
}

function OrderCard({ view }: { view: View }) {
  return (
    <div className="card">
      <div className="head">
        <h2>Guess order</h2>
        <span className="sm muted">Rotates every game</span>
      </div>
      <div className="order">
        {view.order.map((p, i) => (
          <span key={p} className={`tc ${p === view.me ? "me" : ""}`}>
            <FamilyAvatar id={p} />
            {i + 1}. {playerName(p)}
          </span>
        ))}
      </div>
      <p className="sm muted" style={{ margin: 0 }}>
        {playerName(view.order[0])} goes first this game, set automatically by the rotation. Same order every round. Nobody can repeat a score (or OT pick) already taken in that round.
      </p>
    </div>
  );
}

function TurnBar(props: { view: View; kind: GuessKind; open: boolean; gameId: number; onSaved: () => void }) {
  const { view, kind, open } = props;
  const [err, setErr] = useState<string | null>(null);
  const turn = open ? view.turn[kind] : null;
  const status = (p: PlayerId) => {
    const g = view.lines.find((l) => l.player === p)?.guesses[kind];
    return g ? (g !== "hidden" && isSkip(g) ? "skip" : "done") : p === turn ? "now" : "";
  };
  return (
    <>
      <div className="order">
        {view.order.map((p, i) => (
          <span key={p} className={`tc ${status(p)}`}>
            <FamilyAvatar id={p} />
            {i + 1}. {playerName(p)}
            {status(p) === "done" ? " ✓" : ""}
          </span>
        ))}
      </div>
      {open && !turn && <p className="ok" style={{ margin: "0 0 8px" }}>Everyone is in for this round.</p>}
      {open && turn && turn === view.me && <div className="yourturn">Your turn!</div>}
      {open && turn && view.me && turn !== view.me && (
        <p className="sm" style={{ margin: "0 0 8px" }}>
          <b>{playerName(turn)}</b> is up.{" "}
          <button
            className="linkish"
            onClick={async () => {
              try {
                await postGuess(props.gameId, { kind, skip: turn });
                setErr(null);
                props.onSaved();
              } catch (e) {
                setErr((e as Error).message);
              }
            }}
          >
            Skip {playerName(turn)}
          </button>
        </p>
      )}
      {err && <p className="err">{err}</p>}
    </>
  );
}

/* ---------- Forms ---------- */

function Stepper({ team, value, onChange }: { team: TeamSide; value: number; onChange: (n: number) => void }) {
  return (
    <div className="step">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={darkLogo(team.logo)} alt={team.abbrev} />
      <button type="button" onClick={() => onChange(Math.max(0, value - 1))} aria-label={`${team.abbrev} minus`}>
        −
      </button>
      <span className="val">{value}</span>
      <button type="button" onClick={() => onChange(Math.min(20, value + 1))} aria-label={`${team.abbrev} plus`}>
        +
      </button>
    </div>
  );
}

function ScoreForm(props: {
  gameId: number;
  kind: GuessKind;
  snap: GameSnapshot;
  current?: ScoreGuess;
  taken?: Taken;
  waitingFor?: PlayerId | null;
  onSaved: () => void;
  extra?: object;
}) {
  const [l, setL] = useState(props.current?.leafs ?? 3);
  const [o, setO] = useState(props.current?.opp ?? 2);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const clash = props.taken?.find((t) => sameGuess(props.kind, t.guess, { leafs: l, opp: o, at: "" }));
  const tie = l === o;
  const [confirming, setConfirming] = useState(false);
  const submit = async () => {
    setConfirming(false);
    setBusy(true);
    setMsg(null);
    try {
      await postGuess(props.gameId, { kind: props.kind, leafs: l, opp: o, ...props.extra });
      setMsg({ ok: true, text: "Locked in!" });
      props.onSaved();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  };
  return (
    <>
      <div className="form">
        <Stepper team={leafs(props.snap)} value={l} onChange={setL} />
        <Stepper team={opponent(props.snap)} value={o} onChange={setO} />
        <button className="btn go" onClick={() => (props.extra ? submit() : setConfirming(true))} disabled={busy || !!clash || tie || !!props.waitingFor}>
          {props.waitingFor ? `Waiting for ${playerName(props.waitingFor)}` : "Lock it in"}
        </button>
      </div>
      {confirming && (
        <ConfirmLock what={<ScoreLine leafs={l} opp={o} oppAbbrev={opponent(props.snap).abbrev} />} onYes={submit} onNo={() => setConfirming(false)} />
      )}
      {tie && <p className="err">No ties in hockey. Pick a winner.</p>}
      {clash && !tie && (
        <p className="err">
          {playerName(clash.by)} already took <ScoreLine leafs={l} opp={o} oppAbbrev={opponent(props.snap).abbrev} />. Pick another score.
        </p>
      )}
      {!!props.taken?.length && (
        <p className="taken">
          Taken:{" "}
          {props.taken.map((t, i) => (
            <span key={t.by}>
              {i > 0 && ", "}
              {fmtGuess(props.kind, t.guess, opponent(props.snap).abbrev)} ({playerName(t.by)})
            </span>
          ))}
        </p>
      )}
      {msg && <p className={msg.ok ? "ok" : "err"}>{msg.text}</p>}
    </>
  );
}

function ConfirmLock({ what, noun = "score", onYes, onNo }: { what: React.ReactNode; noun?: string; onYes: () => void; onNo: () => void }) {
  return (
    <div className="modal-bg" role="dialog" aria-modal="true" onClick={onNo}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Are you sure?</h2>
        {what && <p className="modal-pick">{what}</p>}
        <p className="muted">Once you lock in your {noun}, it can&apos;t be changed.</p>
        <div className="modal-btns">
          <button className="btn ghost" onClick={onNo}>
            Go back
          </button>
          <button className="btn go" onClick={onYes}>
            Lock it in
          </button>
        </div>
      </div>
    </div>
  );
}

function sortRoster(r: RosterPlayer[]) {
  const order = (p: RosterPlayer) => (p.pos === "G" ? 2 : p.pos === "D" ? 1 : 0);
  return [...r].sort((a, b) => order(a) - order(b) || (a.number ?? 99) - (b.number ?? 99));
}

function ScorerForm(props: {
  gameId: number;
  snap: GameSnapshot;
  current?: ScorerGuess;
  taken?: Taken;
  waitingFor?: PlayerId | null;
  onSaved: () => void;
  extra?: object;
}) {
  const L = leafs(props.snap);
  const O = opponent(props.snap);
  const [team, setTeam] = useState(props.current?.teamAbbrev ?? L.abbrev);
  const [sel, setSel] = useState<number | null>(props.current?.playerId ?? null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const roster = sortRoster(props.snap.roster.filter((p) => p.teamAbbrev === team));
  const takenBy = (id: number) => props.taken?.find((t) => (t.guess as ScorerGuess).playerId === id)?.by;
  const [confirming, setConfirming] = useState(false);
  const submit = async () => {
    if (!sel) return;
    setConfirming(false);
    setBusy(true);
    setMsg(null);
    try {
      await postGuess(props.gameId, { kind: "ot", playerId: sel, ...props.extra });
      setMsg({ ok: true, text: "Locked in!" });
      props.onSaved();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  };
  return (
    <>
      <div className="tt">
        {[L, O].map((t) => (
          <button key={t.abbrev} className={team === t.abbrev ? "on" : ""} onClick={() => setTeam(t.abbrev)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={team === t.abbrev ? t.logo : darkLogo(t.logo)} alt="" />
            {t.name}
          </button>
        ))}
      </div>
      <div className="players">
        {roster.map((p) => {
          const by = takenBy(p.playerId);
          const [first, ...rest] = p.name.split(" ");
          return (
            <button key={p.playerId} className={`pc ${sel === p.playerId ? "sel" : ""}`} disabled={!!by} onClick={() => setSel(p.playerId)}>
              {by && <span className="who-took">{playerName(by)}</span>}
              {p.headshot ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="mug" src={p.headshot} alt="" loading="lazy" />
              ) : (
                <Jersey color="#00205b" stripe="#fff" text={String(p.number ?? "")} />
              )}
              <span className="num">#{p.number}</span>
              <b>{rest.join(" ") || first}</b>
              <small>
                {first} · {p.pos}
              </small>
            </button>
          );
        })}
      </div>
      <div style={{ marginTop: 12 }}>
        <button className="btn go" onClick={() => (props.extra ? submit() : setConfirming(true))} disabled={busy || !sel || !!props.waitingFor}>
          {props.waitingFor ? `Waiting for ${playerName(props.waitingFor)}` : "Lock it in"}
        </button>
      </div>
      {confirming && (
        <ConfirmLock what={props.snap.roster.find((p) => p.playerId === sel)?.name ?? ""} noun="pick" onYes={submit} onNo={() => setConfirming(false)} />
      )}
      {msg && <p className={msg.ok ? "ok" : "err"}>{msg.text}</p>}
    </>
  );
}

function Backfill({ gameId, snap, final, onSaved }: { gameId: number; snap: GameSnapshot; final: boolean; onSaved: () => void }) {
  const [player, setPlayer] = useState<PlayerId>(PLAYERS[0].id);
  const [kind, setKind] = useState<GuessKind>("pre");
  const hadOT = snap.lastPeriodType === "OT" || snap.lastPeriodType === "SO";
  return (
    <div className="card">
      <h2>Admin: enter or fix guesses</h2>
      <p className="muted sm" style={{ marginTop: 0 }}>
        Only you see this. Enter or change anyone&apos;s guess at any time, even after a round has locked or the game is over. Points update on
        their own.
      </p>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <select value={player} onChange={(e) => setPlayer(e.target.value as PlayerId)}>
          {PLAYERS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select value={kind} onChange={(e) => setKind(e.target.value as GuessKind)}>
          {KINDS.filter((k) => k !== "ot" || hadOT || !final).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </div>
      {kind === "ot" ? (
        <ScorerForm key={`${player}-ot`} gameId={gameId} snap={snap} onSaved={onSaved} extra={{ player, backfill: true }} />
      ) : (
        <ScoreForm key={`${player}-${kind}`} gameId={gameId} kind={kind} snap={snap} onSaved={onSaved} extra={{ player, backfill: true }} />
      )}
    </div>
  );
}
