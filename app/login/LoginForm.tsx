"use client";
import NotifyPrompt from "@/components/NotifyPrompt";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN, PLAYERS, playerName, type PlayerId } from "@/lib/config";
import { FamilyAvatar } from "@/components/Jersey";

export default function LoginForm({
  me,
  hasPin,
  next,
}: {
  me: PlayerId | null;
  hasPin: Record<string, boolean>;
  next: string;
}) {
  const router = useRouter();
  const [player, setPlayer] = useState<PlayerId | null>(null);
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const post = async (url: string, body: object = {}) => {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error ?? "Something went wrong.");
    return j;
  };

  if (me) {
    return (
      <>
        <NotifyPrompt inline />
        <div className="card">
          <h2>Signed in as {playerName(me)}</h2>
          <button
            className="btn ghost"
            onClick={async () => {
              await post("/api/logout");
              router.refresh();
            }}
          >
            Sign out
          </button>
          {me === ADMIN && (
            <div style={{ marginTop: 20 }}>
              <h2>Reset a PIN</h2>
              <p className="muted small">
                Clears the PIN so that person can set a new one next time they
                sign in.
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {PLAYERS.map((p) => (
                  <button
                    key={p.id}
                    className="btn ghost"
                    onClick={async () => {
                      try {
                        await post("/api/reset-pin", { player: p.id });
                        setMsg({
                          ok: true,
                          text: `${p.name}'s PIN was reset.`,
                        });
                      } catch (e) {
                        setMsg({ ok: false, text: (e as Error).message });
                      }
                    }}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              {msg && <p className={msg.ok ? "ok" : "err"}>{msg.text}</p>}
            </div>
          )}
        </div>
      </>
    );
  }

  const firstTime = player && !hasPin[player];
  return (
    <div className="card">
      <h2>Who&apos;s guessing?</h2>
      <div className="names">
        {PLAYERS.map((p) => (
          <button
            key={p.id}
            className={`nb ${player === p.id ? "sel" : ""}`}
            onClick={() => setPlayer(p.id)}
          >
            <FamilyAvatar id={p.id} />
            {p.name}
          </button>
        ))}
      </div>
      {player && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setMsg(null);
            try {
              await post("/api/login", { player, pin });
              router.push(next);
              router.refresh();
            } catch (err) {
              setMsg({ ok: false, text: (err as Error).message });
            }
          }}
        >
          <p className="muted small">
            {firstTime
              ? "First time? Pick a 4-digit PIN you'll remember."
              : "Enter your PIN."}
          </p>
          <input
            className="pin"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={8}
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          />
          <button
            className="btn go"
            style={{ width: "100%" }}
            disabled={pin.length < 4}
          >
            {firstTime ? "Set PIN and sign in" : "Sign in"}
          </button>
          {msg && <p className={msg.ok ? "ok" : "err"}>{msg.text}</p>}
        </form>
      )}
    </div>
  );
}
