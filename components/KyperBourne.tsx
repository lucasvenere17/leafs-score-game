"use client";
import { useEffect, useState } from "react";
import { MEDIA } from "@/lib/config";
import { fmtDate, fmtTime } from "@/lib/format";
import type { KBEpisodes } from "@/lib/media";
import { kyperBourneStatus } from "@/lib/showtime";

/* eslint-disable @next/next/no-img-element */
export default function KyperBourne({ eps }: { eps: KBEpisodes | null }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = now ? kyperBourneStatus(now) : null;
  // On air if YouTube says so, or it's show time and the newest episode is already up.
  const live = !!eps?.live || !!s?.live;
  const ms = s && now ? Math.max(0, s.start - now) : 0;
  const hh = Math.floor(ms / 36e5);
  const mm = Math.floor((ms % 36e5) / 6e4);
  const ss = Math.floor((ms % 6e4) / 1e3);
  const ep = eps?.newest ?? null;
  // On air: the live stream. Off air: the latest episode (or the playlist if we couldn't read it).
  const link = ep?.url ?? MEDIA.kyperBourne.playlistUrl;
  const epTitle = ep?.title.replace(/\s*\|\s*Real Kyper & Bourne\s*$/i, "");

  return (
    <section className={`kb ${live ? "on-air" : ""} ${live && ep ? "has-thumb" : ""}`}>
      <a className="kb-thumb" href={link} target="_blank" rel="noreferrer">
        <img src={live && ep ? ep.thumb : "/kyper-bourne.jpg"} alt="Real Kyper & Bourne" />
        {live && <span className="kb-badge">● LIVE</span>}
      </a>
      <div className="kb-info">
        <b className="kb-title">Real Kyper &amp; Bourne</b>
        {!s ? null : live ? (
          <span className="kb-live">● ON AIR NOW</span>
        ) : (
          <span className="sm">
            Next: {fmtDate(new Date(s.start).toISOString())}, {fmtTime(new Date(s.start).toISOString())}
            {hh < 24 && (
              <b className="kb-count">
                {" "}
                {String(hh).padStart(2, "0")}:{String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
              </b>
            )}
          </span>
        )}
        {epTitle && <span className="sm muted kb-ep">{live ? epTitle : `Latest: ${epTitle}`}</span>}
        <span className="kb-links">
          <a className="kb-btn primary" href={link} target="_blank" rel="noreferrer">
            ▶ {live ? "Tune in live" : "Watch latest"}
          </a>
          <a className="kb-btn" href={MEDIA.kyperBourne.playlistUrl} target="_blank" rel="noreferrer">
            Past episodes
          </a>
        </span>
      </div>
    </section>
  );
}
