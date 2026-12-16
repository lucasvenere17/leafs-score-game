// Tiny key-value store: Upstash Redis in production, a local JSON file in dev.
import { Redis } from "@upstash/redis";
import { promises as fs } from "fs";
import path from "path";

export interface Store {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  hgetall<T>(key: string): Promise<Record<string, T>>;
  hset(key: string, field: string, value: unknown): Promise<void>;
  sadd(key: string, member: string): Promise<void>;
  smembers(key: string): Promise<string[]>;
}

function redisStore(url: string, token: string): Store {
  const r = new Redis({ url, token });
  return {
    get: async (k) => (await r.get(k)) as never,
    set: async (k, v) => void (await r.set(k, v)),
    del: async (k) => void (await r.del(k)),
    hgetall: async (k) => ((await r.hgetall(k)) ?? {}) as never,
    hset: async (k, f, v) => void (await r.hset(k, { [f]: v })),
    sadd: async (k, m) => void (await r.sadd(k, m)),
    smembers: async (k) => (await r.smembers(k)).map(String),
  };
}

type FileDb = Record<string, unknown>;
function fileStore(): Store {
  const file = path.join(process.cwd(), ".data", "db.json");
  let chain: Promise<unknown> = Promise.resolve();
  const read = async (): Promise<FileDb> => {
    try {
      return JSON.parse(await fs.readFile(file, "utf8"));
    } catch {
      return {};
    }
  };
  const mutate = (fn: (db: FileDb) => void) =>
    (chain = chain.then(async () => {
      const db = await read();
      fn(db);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, JSON.stringify(db, null, 2));
    })) as Promise<void>;
  return {
    get: async (k) => ((await read())[k] ?? null) as never,
    set: (k, v) => mutate((db) => void (db[k] = v)),
    del: (k) => mutate((db) => void delete db[k]),
    hgetall: async (k) => ((await read())[k] ?? {}) as never,
    hset: (k, f, v) =>
      mutate((db) => void (db[k] = { ...((db[k] as object) ?? {}), [f]: v })),
    sadd: (k, m) =>
      mutate((db) => {
        const s = new Set((db[k] as string[]) ?? []);
        s.add(m);
        db[k] = [...s];
      }),
    smembers: async (k) => ((await read())[k] as string[]) ?? [],
  };
}

let store: Store | null = null;
export function getStore(): Store {
  if (store) return store;
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) store = redisStore(url, token);
  else if (process.env.VERCEL)
    throw new Error(
      "No database connected. In Vercel, open Storage and connect an Upstash Redis database to this project, then redeploy.",
    );
  else store = fileStore();
  return store;
}
