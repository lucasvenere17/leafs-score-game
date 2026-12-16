"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type State =
  | "loading"
  | "unsupported"
  | "ios-install"
  | "off"
  | "on"
  | "denied"
  | "hidden";

function b64ToBytes(b64: string) {
  const s = atob(
    (b64 + "=".repeat((4 - (b64.length % 4)) % 4))
      .replace(/-/g, "+")
      .replace(/_/g, "/"),
  );
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as unknown as { standalone?: boolean }).standalone === true;

export async function registerSW() {
  return navigator.serviceWorker.register("/sw.js");
}

/** Banner that asks to turn notifications on (and explains Add to Home Screen on iPhone). */
export default function NotifyPrompt({ inline = false }: { inline?: boolean }) {
  const [st, setSt] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const path = usePathname();

  useEffect(() => {
    (async () => {
      if (!inline && localStorage.getItem("notify-dismissed") === "1")
        return setSt("hidden");
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        return setSt(isIOS() && !standalone() ? "ios-install" : "unsupported");
      }
      if (Notification.permission === "denied") return setSt("denied");
      const reg = await registerSW();
      const sub = await reg.pushManager.getSubscription();
      if (!sub) return setSt("off");
      const r = await fetch(
        `/api/push/subscribe?endpoint=${encodeURIComponent(sub.endpoint)}`,
      ).then((r) => r.json());
      if (r.on) return setSt("on");
      // Subscribed on this phone but not saved for this account (e.g. signed in as someone else): save it.
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      setSt("on");
    })().catch(() => setSt("unsupported"));
  }, [inline]);

  const turnOn = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setSt(perm === "denied" ? "denied" : "off");
        return;
      }
      const reg = await registerSW();
      await navigator.serviceWorker.ready;
      const { key } = await fetch("/api/push/key").then((r) => r.json());
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: b64ToBytes(key),
        }));
      const r = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      if (!r.ok) throw new Error((await r.json()).error);
      await fetch("/api/push/test", { method: "POST" });
      setSt("on");
      setMsg("You're all set. We just sent you a test notification.");
      // On the Next game tab the banner goes away once notifications are on.
      if (!inline) setTimeout(() => setMsg(null), 4000);
    } catch (e) {
      setMsg(`Couldn't turn on notifications: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      });
      await sub.unsubscribe();
    }
    setSt("off");
    setBusy(false);
  };

  const dismiss = () => {
    localStorage.setItem("notify-dismissed", "1");
    setSt("hidden");
  };

  if (
    st === "loading" ||
    st === "hidden" ||
    (!inline && path.startsWith("/login"))
  )
    return null;
  if (!inline && (st === "on" || st === "unsupported") && !msg) return null;

  return (
    <div className="card notify">
      <div className="notify-row">
        <span className="notify-bell" aria-hidden>
          🔔
        </span>
        <div style={{ flex: 1 }}>
          <b>Notifications</b>
          {st === "on" && (
            <p className="sm muted">
              On for this device. You&apos;ll get a buzz when it&apos;s your
              turn, before puck drop, and when you score points.
            </p>
          )}
          {st === "off" && (
            <p className="sm muted">
              Get a buzz when it&apos;s your turn, before puck drop, when the
              3rd period and OT picks open, and when you score points.
            </p>
          )}
          {st === "denied" && (
            <p className="sm muted">
              Notifications are blocked for this site. Turn them on in your
              phone&apos;s Settings for this app, then come back.
            </p>
          )}
          {st === "unsupported" && (
            <p className="sm muted">
              This browser can&apos;t do notifications.
            </p>
          )}
          {st === "ios-install" && (
            <p className="sm muted">
              On iPhone, first add the app to your Home Screen: tap <b>Share</b>{" "}
              <span aria-hidden>⬆︎</span>, then <b>Add to Home Screen</b>. Open
              it from the new icon and turn on notifications there.
            </p>
          )}
        </div>
      </div>
      <div className="notify-btns">
        {st === "off" && (
          <button className="btn go" onClick={turnOn} disabled={busy}>
            Turn on notifications
          </button>
        )}
        {st === "on" && inline && (
          <>
            <button
              className="btn ghost"
              onClick={() =>
                fetch("/api/push/test", { method: "POST" }).then(() =>
                  setMsg("Test sent."),
                )
              }
            >
              Send a test
            </button>
            <button className="btn ghost" onClick={turnOff} disabled={busy}>
              Turn off
            </button>
          </>
        )}
        {!inline && st !== "on" && (
          <button className="linkish" onClick={dismiss}>
            Not now
          </button>
        )}
      </div>
      {msg && (
        <p className="sm ok" style={{ margin: "8px 0 0" }}>
          {msg}
        </p>
      )}
    </div>
  );
}
