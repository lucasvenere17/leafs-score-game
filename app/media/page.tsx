import KyperBourne from "@/components/KyperBourne";
import { kyperBourneStatus } from "@/lib/showtime";
import { fmtDate, fmtTime } from "@/lib/format";
import { getKyperBourne, getLeafsVideos, getNews, type NewsItem, type VideoItem } from "@/lib/media";

export const dynamic = "force-dynamic";

const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 6e4);
  if (m < 60) return `${m}m ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)}h ago`;
  return fmtDate(iso);
};

function Videos({ items }: { items: VideoItem[] }) {
  return (
    <div className="scroller">
      <div className="vids-row">
        {items.map((v) => (
          <a key={v.id} className="vid" href={v.url} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v.thumb} alt="" loading="lazy" />
            <b>{v.title}</b>
            <small className="muted">
              {fmtDate(v.published)} · {fmtTime(v.published)}
            </small>
          </a>
        ))}
      </div>
      {items.length > 1 && <span className="scroll-hint">Swipe for more ›</span>}
    </div>
  );
}

export default async function Media() {
  const nearShow = Math.abs(kyperBourneStatus(Date.now()).start - Date.now()) < 3 * 36e5 || kyperBourneStatus(Date.now()).live;
  const [news, videos, kb] = await Promise.all([
    getNews().catch((e: Error) => e),
    getLeafsVideos().catch((e: Error) => e),
    getKyperBourne(nearShow).catch(() => null),
  ]);
  return (
    <>
      <KyperBourne eps={kb} />

      <div className="card">
        <h2>Pressers &amp; availability</h2>
        {videos instanceof Error ? (
          <p className="err sm">Couldn&apos;t load Leafs videos: {videos.message}</p>
        ) : videos.pressers.length ? (
          <Videos items={videos.pressers} />
        ) : (
          <p className="muted sm">No recent press conferences.</p>
        )}
      </div>

      <div className="card">
        <h2>Latest news</h2>
        {news instanceof Error ? (
          <p className="err sm">Couldn&apos;t load news: {news.message}</p>
        ) : (
          <ul className="news">
            {(news as NewsItem[]).map((n) => (
              <li key={n.link}>
                <a className="news-item" href={n.link} target="_blank" rel="noreferrer">
                  {n.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={n.image} alt="" loading="lazy" />
                  ) : (
                    <span className="news-ph">🍁</span>
                  )}
                  <span>
                    <b>{n.title}</b>
                    <small className="muted">
                      {n.source} · {ago(n.published)}
                    </small>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      {!(videos instanceof Error) && videos.latest.length > 0 && (
        <div className="card">
          <h2>More from the Leafs</h2>
          <Videos items={videos.latest} />
        </div>
      )}
    </>
  );
}
