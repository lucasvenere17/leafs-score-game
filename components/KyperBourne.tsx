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
  const liveVid = live && eps?.newest ? eps.newest : null;
  const past = eps?.past ?? [];
  const tuneIn = liveVid?.url ?? MEDIA.kyperBourne.playlistUrl;

  return (
    <section className={`kb ${live ? "on-air" : ""}`}>
      {liveVid ? (
        <a className="kb-thumb" href={liveVid.url} target="_blank" rel="noreferrer">
          <img src={liveVid.thumb} alt={liveVid.title} />
          <span className="kb-badge">● LIVE</span>
        </a>
      ) : (
        <img className="kb-art" src="/kyper-bourne.jpg" alt="Real Kyper & Bourne" />
      )}
      <div className="kb-info">
        {!s ? null : live ? (
          <>
            <div className="kb-live">● ON AIR NOW</div>
            {liveVid && <b className="sm">{liveVid.title}</b>}
            <p className="sm muted">Weekdays 4–6 PM on Sportsnet{s.live ? `, until ${fmtTime(new Date(s.end).toISOString())}` : ""}</p>
          </>
        ) : (
          <>
            <div className="sm muted">Next episode</div>
            <div className="kb-when">
              {fmtDate(new Date(s.start).toISOString())}, {fmtTime(new Date(s.start).toISOString())}
            </div>
            {hh < 24 && (
              <div className="kb-count">
                {String(hh).padStart(2, "0")}:{String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
              </div>
            )}
          </>
        )}
        <a className={`btn ${live ? "go" : "ghost"}`} href={tuneIn} target="_blank" rel="noreferrer">
          {live ? "Tune in on YouTube ▶" : "Past episodes on YouTube ▶"}
        </a>
      </div>
      {past.length > 0 && (
        <div className="kb-past">
          <div className="sm muted">Recent episodes</div>
          <div className="vids">
            {past.map((v) => (
              <a key={v.id} className="vid" href={v.url} target="_blank" rel="noreferrer">
                <img src={v.thumb} alt="" loading="lazy" />
                <b>{v.title.replace(/\s*\|\s*Real Kyper & Bourne\s*$/i, "")}</b>
              </a>
            ))}
          </div>
          <a className="sm" href={MEDIA.kyperBourne.playlistUrl} target="_blank" rel="noreferrer">
            All episodes →
          </a>
        </div>
      )}
    </section>
  );
}
