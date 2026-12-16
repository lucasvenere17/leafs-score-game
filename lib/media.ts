// News and video feeds for the Media tab. All server-side, cached.
import { MEDIA } from "./config.ts";
import { getStore } from "./store.ts";

export interface NewsItem {
  title: string;
  link: string;
  source: string;
  published: string;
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

export async function getNews(limit = 20): Promise<NewsItem[]> {
  const q = encodeURIComponent(`${MEDIA.newsQuery} when:7d`);
  const xml = await getText(`https://news.google.com/rss/search?q=${q}&hl=en-CA&gl=CA&ceid=CA:en`, 900);
  const seen = new Set<string>();
  return parseNewsRss(xml)
    .filter((n) => (seen.has(n.title) ? false : (seen.add(n.title), true)))
    .sort((a, b) => b.published.localeCompare(a.published))
    .slice(0, limit);
}

async function leafsChannelId(): Promise<string> {
  if (MEDIA.leafsYouTubeChannelId) return MEDIA.leafsYouTubeChannelId;
  const store = getStore();
  const cached = await store.get<string>("yt:leafs");
  if (cached) return cached;
  const html = await getText(`https://www.youtube.com/${MEDIA.leafsYouTube}`, 86400);
  const id = html.match(/"channelId":"(UC[\w-]{22})"/)?.[1] ?? html.match(/channel\/(UC[\w-]{22})/)?.[1];
  if (!id) throw new Error("Couldn't find the Leafs YouTube channel");
  await store.set("yt:leafs", id);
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

const PRESSER = /press|media availability|availability|post-?game|pre-?game|practice|berube|treliving|speaks|talks|reacts|morning skate/i;

export async function getLeafsVideos(): Promise<{ pressers: VideoItem[]; latest: VideoItem[] }> {
  const id = await leafsChannelId();
  const all = parseYouTubeRss(await getText(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, 900));
  return { pressers: all.filter((v) => PRESSER.test(v.title)).slice(0, 8), latest: all.filter((v) => !PRESSER.test(v.title)).slice(0, 6) };
}
