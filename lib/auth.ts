// Name + PIN login, kept in a signed cookie.
import { cookies } from "next/headers";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { isPlayer, type PlayerId } from "./config.ts";
import { getStore } from "./store.ts";

const COOKIE = "lsg_session";

async function secret(): Promise<string> {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const store = getStore();
  let s = await store.get<string>("secret");
  if (!s) {
    s = randomBytes(32).toString("hex");
    await store.set("secret", s);
  }
  return s;
}

const sign = (value: string, key: string) => createHmac("sha256", key).update(value).digest("hex");

export async function currentPlayer(): Promise<PlayerId | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [id, sig] = raw.split(".");
  if (!isPlayer(id) || !sig) return null;
  const expected = sign(id, await secret());
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  return id;
}

export async function startSession(id: PlayerId) {
  (await cookies()).set(COOKIE, `${id}.${sign(id, await secret())}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

function hashPin(pin: string, salt = randomBytes(16).toString("hex")) {
  return `${salt}:${scryptSync(pin, salt, 32).toString("hex")}`;
}

export async function hasPin(id: PlayerId) {
  return !!(await getStore().get<string>(`pin:${id}`));
}

/** First login sets the PIN; later logins must match it. */
export async function checkOrSetPin(id: PlayerId, pin: string): Promise<"ok" | "created" | "wrong"> {
  const store = getStore();
  const saved = await store.get<string>(`pin:${id}`);
  if (!saved) {
    await store.set(`pin:${id}`, hashPin(pin));
    return "created";
  }
  const [salt] = saved.split(":");
  const a = Buffer.from(hashPin(pin, salt));
  const b = Buffer.from(saved);
  return a.length === b.length && timingSafeEqual(a, b) ? "ok" : "wrong";
}

export async function resetPin(id: PlayerId) {
  await getStore().del(`pin:${id}`);
}
