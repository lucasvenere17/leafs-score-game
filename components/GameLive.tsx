"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ADMIN, PLAYERS, POINTS, playerName, type PlayerId } from "@/lib/config";
import type { GameView } from "@/lib/game";
import { isFinal, isLive, leafs, opponent, type GameSnapshot, type RosterPlayer } from "@/lib/nhl";
import { KIND_LABEL, KINDS, type Guess, type GuessKind, type ScoreGuess, type ScorerGuess, type WindowStatus } from "@/lib/rules";
import { fmtDateTime, periodLabel } from "@/lib/format";

type View = GameView & { me: PlayerId | null };

function statusLine(s: GameSnapshot) {
  if (isFinal(s.state)) {
    const lp = s.lastPeriodType;
    return lp === "OT" ? "Final / OT" : lp === "SO" ? "Final / SO" : "Final";
  }
  if (isLive(s.state)) {
    const p = periodLabel(s.period, s.periodType);
    if (s.inIntermission) return `${p} intermission`;
    return `${p} · ${s.timeRemaining}`;
  }
  if (s.state === "PRE") return `Warmups · puck drop ${fmtDateTime(s.startTimeUTC)}`;
  return fmtDateTime(s.startTimeUTC);
}

const fmtGuess = (k: GuessKind, g: Guess | "hidden" | undefined, s: GameSnapshot) => {
  if (!g) return "—";
  if (g === "hidden") return "🔒 in";
  if (k === "ot") return (g as ScorerGuess).playerName;
  const sg = g as ScoreGuess;
  return `${sg.leafs}-${sg.opp}`;
};

const WINDOW_TEXT: Record<GuessKind, Record<WindowStatus, string>> = {
  pre: {
    open: "Locks at puck drop.",
    upcoming: "",
    locked: "Locked at puck drop.",
    na: "",
  },
  int2: {
    upcoming: "Opens during the 2nd intermission.",
    open: "Open now. Locks when the 3rd period starts.",
    locked: "Locked.",
    na: "",
  },
  ot: {
    upcoming: "Opens only if the game is tied after 60 minutes.",
    open: "We're going to overtime! Pick who scores. Locks a minute into OT.",
    locked: "Locked.",
    na: "No overtime this game.",
  },
};

export default function GameLive({ gameId, initial }: { gameId: number; initial: View }) {
  const [view, setView] = useState<View>(initial);
  const [error, setError] = useState<string | null>(null);
  const s = view.snap;
  const live = isLive(s.state);
  const final = isFinal(s.state);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch(`/api/game/${gameId}`, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setView(j);
      setError(null);
    } catch (e) {
      setError(`Couldn't refresh: ${(e as Error).message}`);
    }
  }, [gameId]);

  useEffect(() => {
    if (final) return;
    const ms = live ? 10_000 : 30_000;
    const t = setInterval(refresh, ms);
    const onVis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [final, live, refresh]);

  const L = leafs(s);
  const O = opponent(s);
  const mine = (k: GuessKind) => view.lines.find((l) => l.player === view.me)?.guesses[k] as Guess | undefined;

  return (
    <>
      <section className="board">
        <div className="board-status">
          {live && !s.inIntermission && <span className="live-dot" />}
          {statusLine(s)}
        </div>
        <div className="teams">
          <TeamBlock t={s.away} />
          <div className="score">
            <span>{s.away.score ?? "–"}</span>
            <span className="dash">–</span>
            <span>{s.home.score ?? "–"}</span>
          </div>
          <TeamBlock t={s.home} />
        </div>
        {s.goals.length > 0 && (
          <div className="goals">
            {s.goals.map((g, i) => (
              <div key={i}>
                {periodLabel(g.period, g.periodType)} {g.time} · <b>{g.teamAbbrev}</b> {g.name}
              </div>
            ))}
          </div>
        )}
      </section>

      {error && <p className="err">{error}</p>}

      {!view.me && !final && (
        <div className="card">
          <Link href={`/login?next=/game/${gameId}`} className="btn" style={{ display: "inline-block", textDecoration: "none" }}>
            Sign in to submit your guesses
          </Link>
        </div>
      )}

      {!final &&
        KINDS.map((k) => {
          const st = view.windows[k];
          if (k === "ot" && st === "na") return null;
          return (
            <div key={k} className={`card window ${st}`}>
              <div className="window-head">
                <h2>{KIND_LABEL[k]}</h2>
                <span className={`pill ${st}`}>
                  {st === "open" ? "Open" : st === "locked" ? "Locked" : "Not yet"} · {POINTS[k]} pt{POINTS[k] > 1 ? "s" : ""}
                </span>
              </div>
              <p className="muted small" style={{ marginTop: 0 }}>
                {k !== "ot" && st !== "locked" ? `Guess the official final score, ${L.abbrev} first. ` : ""}
                {WINDOW_TEXT[k][st]}
              </p>
              {view.me && mine(k) && (
                <p className="small">
                  Your guess: <b>{fmtGuess(k, mine(k), s)}</b>
                </p>
              )}
              {view.me && st === "open" &&
                (k === "ot" ? (
                  <ScorerForm gameId={gameId} snap={s} current={mine(k) as ScorerGuess | undefined} onSaved={refresh} />
                ) : (
                  <ScoreForm
                    gameId={gameId}
                    kind={k}
                    leafsAbbrev={L.abbrev}
                    oppAbbrev={O.abbrev}
                    current={mine(k) as ScoreGuess | undefined}
                    onSaved={refresh}
                  />
                ))}
            </div>
          );
        })}

      <div className="card">
        <h2>{final ? "Results" : "Guesses"}</h2>
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th>Pre-game</th>
              <th>2nd int.</th>
              <th>OT scorer</th>
              {view.result && <th className="num">Pts</th>}
            </tr>
          </thead>
          <tbody>
            {view.lines.map((l) => (
              <tr key={l.player}>
                <td>
                  <b>{playerName(l.player)}</b>
                </td>
                {KINDS.map((k) => (
                  <td key={k} className={l.points[k] ? "hit" : ""}>
                    {fmtGuess(k, l.guesses[k], s)}
                    {l.points[k] ? ` +${l.points[k]}` : ""}
                  </td>
                ))}
                {view.result && <td className="num pts">{l.total}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {view.result?.lastPeriodType === "OT" && view.result.otScorerName && (
          <p className="small muted">OT winner: {view.result.otScorerName}</p>
        )}
        {view.result?.lastPeriodType === "SO" && (
          <p className="small muted">Decided in a shootout, so no OT scorer point. Scores are judged on the official final.</p>
        )}
        {!final && <p className="small muted">🔒 means they've guessed. Guesses show once each window locks.</p>}
      </div>

      {final && view.me === ADMIN && <Backfill gameId={gameId} snap={s} onSaved={refresh} />}
    </>
  );
}

function TeamBlock({ t }: { t: GameSnapshot["home"] }) {
  return (
    <div className="team">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={t.logo.replace("_light", "_dark")} alt={t.abbrev} />
      <div className="abbr">{t.abbrev}</div>
      {t.sog != null && <div className="sog">{t.sog} SOG</div>}
    </div>
  );
}

async function postGuess(gameId: number, body: object) {
  const r = await fetch(`/api/game/${gameId}/guess`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Something went wrong.");
}

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="stepper">
      <label>{label}</label>
      <button type="button" onClick={() => onChange(Math.max(0, value - 1))} aria-label={`${label} minus`}>
        −
      </button>
      <span className="val">{value}</span>
      <button type="button" onClick={() => onChange(Math.min(20, value + 1))} aria-label={`${label} plus`}>
        +
      </button>
    </div>
  );
}

function ScoreForm(props: {
  gameId: number;
  kind: GuessKind;
  leafsAbbrev: string;
  oppAbbrev: string;
  current?: ScoreGuess;
  onSaved: () => void;
  extra?: object;
}) {
  const [l, setL] = useState(props.current?.leafs ?? 3);
  const [o, setO] = useState(props.current?.opp ?? 2);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await postGuess(props.gameId, { kind: props.kind, leafs: l, opp: o, ...props.extra });
      setMsg({ ok: true, text: "Saved!" });
      props.onSaved();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  };
  return (
    <>
      <div className="score-form">
        <Stepper label={props.leafsAbbrev} value={l} onChange={setL} />
        <Stepper label={props.oppAbbrev} value={o} onChange={setO} />
        <button className="btn" onClick={submit} disabled={busy}>
          {props.current ? "Update" : "Submit"}
        </button>
      </div>
      {msg && <p className={msg.ok ? "ok" : "err"}>{msg.text}</p>}
    </>
  );
}

function sortRoster(r: RosterPlayer[]) {
  const order = (p: RosterPlayer) => (p.pos === "G" ? 2 : p.pos === "D" ? 1 : 0);
  return [...r].sort((a, b) => order(a) - order(b) || (a.number ?? 99) - (b.number ?? 99));
}

function ScorerForm(props: { gameId: number; snap: GameSnapshot; current?: ScorerGuess; onSaved: () => void; extra?: object }) {
  const L = leafs(props.snap);
  const O = opponent(props.snap);
  const [team, setTeam] = useState(props.current?.teamAbbrev ?? L.abbrev);
  const [sel, setSel] = useState<number | null>(props.current?.playerId ?? null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const roster = sortRoster(props.snap.roster.filter((p) => p.teamAbbrev === team));
  const submit = async () => {
    if (!sel) return;
    setBusy(true);
    setMsg(null);
    try {
      await postGuess(props.gameId, { kind: "ot", playerId: sel, ...props.extra });
      setMsg({ ok: true, text: "Saved!" });
      props.onSaved();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    setBusy(false);
  };
  return (
    <>
      <div className="team-tabs">
        {[L, O].map((t) => (
          <button key={t.abbrev} className={`btn ${team === t.abbrev ? "" : "ghost"}`} onClick={() => setTeam(t.abbrev)}>
            {t.abbrev}
          </button>
        ))}
      </div>
      <div className="players">
        {roster.map((p) => (
          <button key={p.playerId} className={`player-btn ${sel === p.playerId ? "sel" : ""}`} onClick={() => setSel(p.playerId)}>
            <span className="num">{p.number ?? ""}</span>
            <span>
              {p.name}
              <br />
              <span className="small" style={{ opacity: 0.7 }}>
                {p.pos}
              </span>
            </span>
          </button>
        ))}
      </div>
      <div style={{ marginTop: 12 }}>
        <button className="btn" onClick={submit} disabled={busy || !sel}>
          {props.current ? "Update pick" : "Lock in pick"}
        </button>
      </div>
      {msg && <p className={msg.ok ? "ok" : "err"}>{msg.text}</p>}
    </>
  );
}

function Backfill({ gameId, snap, onSaved }: { gameId: number; snap: GameSnapshot; onSaved: () => void }) {
  const [player, setPlayer] = useState<PlayerId>(PLAYERS[0].id);
  const [kind, setKind] = useState<GuessKind>("pre");
  const hadOT = snap.lastPeriodType === "OT" || snap.lastPeriodType === "SO";
  return (
    <div className="card">
      <h2>Enter past guesses</h2>
      <p className="muted small" style={{ marginTop: 0 }}>
        Admin only. Use this to backfill guesses from the group chat.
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
          {KINDS.filter((k) => k !== "ot" || hadOT).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </div>
      {kind === "ot" ? (
        <ScorerForm key={`${player}-ot`} gameId={gameId} snap={snap} onSaved={onSaved} extra={{ player, backfill: true }} />
      ) : (
        <ScoreForm
          key={`${player}-${kind}`}
          gameId={gameId}
          kind={kind}
          leafsAbbrev={leafs(snap).abbrev}
          oppAbbrev={opponent(snap).abbrev}
          onSaved={onSaved}
          extra={{ player, backfill: true }}
        />
      )}
    </div>
  );
}
