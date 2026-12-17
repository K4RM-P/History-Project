import "server-only";
import { Redis } from "@upstash/redis";
import { emptyGame, NOOP, newId } from "./game";
import { ApiError } from "./errors";
import type { Game } from "./types";

interface Store {
  kind: "redis" | "memory";
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  setNx(key: string, value: string, px: number): Promise<boolean>;
  /** Atomically: if `lockKey` still holds `owner`, write `key` and release the lock. Returns false if the lock was lost. */
  commitAndRelease(lockKey: string, owner: string, key: string, value: unknown): Promise<boolean>;
  /** Atomically release `lockKey` only if it still holds `owner`. */
  release(lockKey: string, owner: string): Promise<void>;
}

const COMMIT_LUA = `if redis.call("GET", KEYS[1]) == ARGV[1] then redis.call("SET", KEYS[2], ARGV[2]) redis.call("DEL", KEYS[1]) return 1 else return 0 end`;
const RELEASE_LUA = `if redis.call("GET", KEYS[1]) == ARGV[1] then return redis.call("DEL", KEYS[1]) else return 0 end`;

// The Vercel Marketplace sometimes names these KV_REST_API_* instead of UPSTASH_REDIS_REST_*.
function redisEnv() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

function redisStore(url: string, token: string): Store {
  const redis = new Redis({ url, token });
  return {
    kind: "redis",
    get: (k) => redis.get(k),
    set: async (k, v) => {
      await redis.set(k, v);
    },
    setNx: async (k, v, px) => (await redis.set(k, v, { nx: true, px })) === "OK",
    commitAndRelease: async (lockKey, owner, key, value) =>
      Number(await redis.eval(COMMIT_LUA, [lockKey, key], [owner, JSON.stringify(value)])) === 1,
    release: async (lockKey, owner) => {
      await redis.eval(RELEASE_LUA, [lockKey], [owner]);
    },
  };
}

interface MemShape {
  data: Map<string, unknown>;
  locks: Map<string, { owner: string; exp: number }>;
}
function memoryStore(): Store {
  const g = globalThis as unknown as { __cwcfMem?: MemShape };
  const mem = (g.__cwcfMem ??= { data: new Map(), locks: new Map() });
  const owns = (k: string, owner: string) => {
    const l = mem.locks.get(k);
    return !!l && l.owner === owner && l.exp > Date.now();
  };
  return {
    kind: "memory",
    get: async (k) => (mem.data.has(k) ? structuredClone(mem.data.get(k)) : null),
    set: async (k, v) => {
      mem.data.set(k, structuredClone(v));
    },
    setNx: async (k, v, px) => {
      const l = mem.locks.get(k);
      if (l && l.exp > Date.now()) return false;
      mem.locks.set(k, { owner: v, exp: Date.now() + px });
      return true;
    },
    commitAndRelease: async (lockKey, owner, key, value) => {
      if (!owns(lockKey, owner)) return false;
      mem.data.set(key, structuredClone(value));
      mem.locks.delete(lockKey);
      return true;
    },
    release: async (lockKey, owner) => {
      if (owns(lockKey, owner)) mem.locks.delete(lockKey);
    },
  };
}

let _store: Store | null = null;
export function getStore(): Store {
  if (!_store) {
    const env = redisEnv();
    if (env) {
      _store = redisStore(env.url, env.token);
    } else if (process.env.VERCEL) {
      // Each Vercel instance has its own memory: a new instance would see an empty game and
      // every device would be signed out mid-game. Refuse loudly instead.
      throw new ApiError(503, "Database not configured: set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in Vercel");
    } else {
      _store = memoryStore();
    }
  }
  return _store;
}
/** For tests: drop the cached store so a fresh memory store is picked up. */
export function _resetStoreForTests() {
  _store = null;
  (globalThis as unknown as { __cwcfMem?: unknown }).__cwcfMem = undefined;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Fill in any field missing from a stored game (older deploys, partial data) so reads never crash. */
export function normalizeGame(raw: unknown): Game {
  const base = emptyGame();
  if (!raw || typeof raw !== "object") return base;
  const g = { ...base, ...(raw as Partial<Game> & { hostToken?: string | null; checkerToken?: string | null }) };
  const legacy = raw as { hostToken?: string | null; checkerToken?: string | null };
  const tokens = (v: unknown, old?: string | null) => {
    const list = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    if (old && !list.includes(old)) list.push(old);
    return list;
  };
  g.hostTokens = tokens(g.hostTokens, legacy.hostToken);
  g.checkerTokens = tokens(g.checkerTokens, legacy.checkerToken);
  delete (g as { hostToken?: unknown }).hostToken;
  delete (g as { checkerToken?: unknown }).checkerToken;
  for (const k of ["teams", "reviews", "clueQueue", "events"] as const) if (!Array.isArray(g[k])) (g[k] as unknown[]) = [];
  if (typeof g.version !== "number") g.version = 0;
  if (typeof g.wheelEnabled !== "boolean") g.wheelEnabled = true;
  if (!Array.isArray(g.twistLog)) g.twistLog = [];
  if (g.banner === undefined) g.banner = null;
  const wheelDefaults = { twist: null, sabotage: null, sabotageCount: 0, twistsSeen: [] as string[], spunStage: 0 };
  g.teams = g.teams.map((t) => Object.assign({}, wheelDefaults, t));
  return g;
}

/** Read the game. `exists` is false when nothing has ever been written (or the data is gone). */
export async function readGameRaw(): Promise<{ game: Game; exists: boolean }> {
  const raw = await getStore().get("game");
  return { game: normalizeGame(raw), exists: raw != null };
}
export async function readGame(): Promise<Game> {
  return (await readGameRaw()).game;
}

const LOCK_KEY = "game:lock";
const LOCK_TTL_MS = 8000;

/**
 * Lock, read, apply fn, bump version, then write + release atomically (only if we still hold the lock,
 * so a slow request can never overwrite a newer game). fn may run more than once and must be pure
 * apart from mutating the draft it is handed.
 */
export async function mutate<T>(fn: (g: Game) => T): Promise<T> {
  const store = getStore();
  for (let attempt = 0; attempt < 3; attempt++) {
    const owner = newId();
    let locked = false;
    for (let i = 0; i < 60 && !locked; i++) {
      locked = await store.setNx(LOCK_KEY, owner, LOCK_TTL_MS);
      if (!locked) await sleep(30 + Math.random() * 40);
    }
    if (!locked) throw new ApiError(503, "Server busy, try again");
    let committed = false;
    try {
      const game = await readGame();
      const result = fn(game);
      const isNoop = typeof result === "object" && result !== null && (result as { __noop?: boolean }).__noop === true;
      if (isNoop) return result;
      game.version += 1;
      committed = await store.commitAndRelease(LOCK_KEY, owner, "game", game);
      if (committed) return result;
      // Lock expired under us: our read may be stale, so start over.
    } finally {
      if (!committed) await store.release(LOCK_KEY, owner).catch(() => {});
    }
  }
  throw new ApiError(503, "Server busy, try again");
}

export async function touchChecker() {
  await getStore().set("checker:lastSeen", Date.now());
}
export async function checkerLastSeen(): Promise<number> {
  const v = await getStore().get("checker:lastSeen");
  return typeof v === "number" ? v : Number(v) || 0;
}
export { NOOP };
