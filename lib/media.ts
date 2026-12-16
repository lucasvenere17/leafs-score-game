// News and video feeds for the Media tab. All server-side, cached.
import { MEDIA } from "./config.ts";
import { getStore } from "./store.ts";

export interface NewsItem {
  title: string;
  link: string;
  source: string;
  published: string;
  image?: string;
}

export interface VideoItem {
  id: string;
  title: string;
  published: string;
  thumb: string;
  url: string;
}

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
const tag = (xml: string, name: string) => decode(xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] ?? "");

async function getText(url: string, revalidate: number) {
  const r = await fetch(url, { next: { revalidate }, headers: { "User-Agent": "Mozilla/5.0 (family Leafs app)" } });
  if (!r.ok) throw new Error(`${new URL(url).host} returned ${r.status}`);
  return r.text();
}

export function parseNewsRss(xml: string): NewsItem[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => {
    const source = tag(it, "source");
    let title = tag(it, "title");
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    return { title, link: tag(it, "link"), source, published: new Date(tag(it, "pubDate")).toISOString() };
  });
}

/** Bing News RSS: same idea as Google News, but each story carries a thumbnail. */
export function parseBingNewsRss(xml: string): NewsItem[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => {
    let link = tag(it, "link");
    try {
      link = new URL(link).searchParams.get("url") ?? link; // unwrap Bing's click-tracking link
    } catch {
      /* keep as is */
    }
    const img = tag(it, "News:Image");
    return {
      title: tag(it, "title"),
      link,
      source: tag(it, "News:Source").replace(/ on MSN$/, ""),
      published: new Date(tag(it, "pubDate")).toISOString(),
      image: img ? `${img.replace(/^http:/, "https:")}&w=240&h=160&c=14` : undefined,
    };
  });
}

export async function getNews(limit = 12): Promise<NewsItem[]> {
  let items: NewsItem[];
  try {
    const q = encodeURIComponent(MEDIA.newsQuery);
    items = parseBingNewsRss(await getText(`https://www.bing.com/news/search?q=${q}&format=rss&mkt=en-CA`, 900));
    if (!items.length) throw new Error("empty");
  } catch {
    const q = encodeURIComponent(`${MEDIA.newsQuery} when:7d`);
    items = parseNewsRss(await getText(`https://news.google.com/rss/search?q=${q}&hl=en-CA&gl=CA&ceid=CA:en`, 900));
  }
  const seen = new Set<string>();
  return items
    .filter((n) => (seen.has(n.title) ? false : (seen.add(n.title), true)))
    .sort((a, b) => b.published.localeCompare(a.published))
    .slice(0, limit);
}

/** The page owner's channel id, not one of the channels it features. */
export function channelIdFromPage(html: string): string | undefined {
  return (
    html.match(/"externalId":"(UC[\w-]{22})"/)?.[1] ??
    html.match(/feeds\/videos\.xml\?channel_id=(UC[\w-]{22})/)?.[1] ??
    html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/)?.[1] ??
    html.match(/<meta itemprop="identifier" content="(UC[\w-]{22})"/)?.[1]
  );
}

async function leafsChannelId(): Promise<string> {
  if (MEDIA.leafsYouTubeChannelId) return MEDIA.leafsYouTubeChannelId;
  const store = getStore();
  // v2 key: an earlier version could cache another channel's id (the first "channelId" on the page
  // can belong to a featured channel such as the Marlies).
  const cached = await store.get<string>("yt:leafs:v2");
  if (cached) return cached;
  const html = await getText(`https://www.youtube.com/${MEDIA.leafsYouTube}`, 86400);
  const id = channelIdFromPage(html);
  if (!id) throw new Error("Couldn't find the Leafs YouTube channel");
  await store.set("yt:leafs:v2", id);
  return id;
}

export function parseYouTubeRss(xml: string): VideoItem[] {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
    const id = tag(e, "yt:videoId");
    return {
      id,
      title: tag(e, "title"),
      published: tag(e, "published"),
      thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      url: `https://www.youtube.com/watch?v=${id}`,
    };
  });
}

const NOT_LEAFS = /marlies|\bAHL\b|calder cup/i;
const PRESSER = /press|media availability|availability|post[- ]?game|pre[- ]?game|practice|morning skate|hiller|speaks|talks|reacts/i;

export async function getLeafsVideos(): Promise<{ pressers: VideoItem[]; latest: VideoItem[] }> {
  const id = await leafsChannelId();
  // The Leafs channel also posts Toronto Marlies (AHL) videos; keep only the big club.
  const all = parseYouTubeRss(await getText(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, 900)).filter((v) => !NOT_LEAFS.test(v.title));
  return { pressers: all.filter((v) => PRESSER.test(v.title)).slice(0, 8), latest: all.filter((v) => !PRESSER.test(v.title)).slice(0, 6) };
}

export interface KBEpisodes {
  /** Newest episode; while on air this is the live stream. */
  newest: VideoItem | null;
  /** True when YouTube marks the newest item as live right now. */
  live: boolean;
  past: VideoItem[];
}

const unjson = (s: string) => {
  try {
    return JSON.parse(`"${s}"`) as string;
  } catch {
    return s;
  }
};

/** Reads the items at the top of a YouTube playlist page. */
export function parsePlaylistPage(html: string): { id: string; title: string; live: boolean }[] {
  const out: { id: string; title: string; live: boolean }[] = [];
  for (const part of html.split(/"(?:playlistVideoRenderer|lockupViewModel)":/).slice(1)) {
    const chunk = part.slice(0, 8000);
    const id = chunk.match(/"(?:videoId|contentId)":"([\w-]{11})"/)?.[1];
    if (!id || out.some((o) => o.id === id)) continue;
    const raw = chunk.match(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/)?.[1] ?? chunk.match(/"content":"((?:[^"\\]|\\.)*)"/)?.[1] ?? "";
    out.push({ id, title: unjson(raw), live: /"style":"LIVE"|BADGE_STYLE_TYPE_LIVE_NOW|THUMBNAIL_OVERLAY_BADGE_STYLE_LIVE/.test(chunk) });
  }
  return out;
}

const kbVideo = (id: string, title: string, published = ""): VideoItem => ({
  id,
  title,
  published,
  thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  url: `https://www.youtube.com/watch?v=${id}&list=${MEDIA.kyperBourne.playlistId}`,
});

export async function getKyperBourne(onAirWindow: boolean): Promise<KBEpisodes> {
  const pl = MEDIA.kyperBourne.playlistId;
  // The playlist page shows the live stream right away; the RSS feed can lag behind.
  try {
    const items = parsePlaylistPage(await getText(`https://www.youtube.com/playlist?list=${pl}&hl=en`, onAirWindow ? 120 : 1800));
    if (items.length) {
      const [first, ...rest] = items;
      return {
        newest: kbVideo(first.id, first.title),
        live: first.live,
        past: (first.live ? rest : items).slice(0, 4).map((i) => kbVideo(i.id, i.title)),
      };
    }
  } catch {
    /* fall back to RSS */
  }
  const rss = parseYouTubeRss(await getText(`https://www.youtube.com/feeds/videos.xml?playlist_id=${pl}`, 900)).map((v) =>
    kbVideo(v.id, v.title, v.published),
  );
  return { newest: rss[0] ?? null, live: false, past: rss.slice(0, 4) };
}
