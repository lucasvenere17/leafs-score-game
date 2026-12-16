"use client";
import { useEffect, useState } from "react";
import { MEDIA } from "@/lib/config";
import { fmtDate, fmtTime } from "@/lib/format";
import { kyperBourneStatus } from "@/lib/showtime";

export default function KyperBourne() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = now ? kyperBourneStatus(now) : null;
  const ms = s && now ? Math.max(0, s.start - now) : 0;
  const hh = Math.floor(ms / 36e5);
  const mm = Math.floor((ms % 36e5) / 6e4);
  const ss = Math.floor((ms % 6e4) / 1e3);
  return (
    <section className={`kb ${s?.live ? "on-air" : ""}`}>
      <div className="kb-card">
        <div className="kb-real">REAL</div>
        <div className="kb-names">
          KYPER <span>&amp;</span> BOURNE
        </div>
        <div className="kb-sub">Weekdays 4–6 PM · Sportsnet</div>
      </div>
      <div className="kb-info">
        {!s ? null : s.live ? (
          <>
            <div className="kb-live">● ON AIR NOW</div>
            <p className="sm muted">Until {fmtTime(new Date(s.end).toISOString())}</p>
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
        <a className={`btn ${s?.live ? "go" : "ghost"}`} href={MEDIA.kyperBourne.watchUrl} target="_blank" rel="noreferrer">
          {s?.live ? "Tune in on YouTube ▶" : "YouTube ▶"}
        </a>
      </div>
    </section>
  );
}
