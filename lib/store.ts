import "server-only";
import { Redis } from "@upstash/redis";
import { emptyGame, NOOP, newId } from "./game";
import { ApiError } from "./errors";
import type { Game } from "./types";

interface Store {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  setNx(key: string, value: string, px: number): Promise<boolean>;
  del(key: string): Promise<void>;
}

function redisStore(): Store {
  const redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL!,
    token: process.env.UPSTASH_REDIS_REST_TOKEN!,
  });
  return {
    get: (k) => redis.get(k),
    set: async (k, v) => {
      await redis.set(k, v);
    },
    setNx: async (k, v, px) => (await redis.set(k, v, { nx: true, px })) === "OK",
    del: async (k) => {
      await redis.del(k);
    },
  };
}

interface MemShape {
  data: Map<string, unknown>;
  locks: Map<string, number>;
}
function memoryStore(): Store {
  const g = globalThis as unknown as { __cwcfMem?: MemShape };
  const mem = (g.__cwcfMem ??= { data: new Map(), locks: new Map() });
  return {
    get: async (k) => (mem.data.has(k) ? structuredClone(mem.data.get(k)) : null),
    set: async (k, v) => {
      mem.data.set(k, structuredClone(v));
    },
    setNx: async (k, v, px) => {
      const exp = mem.locks.get(k);
      if (exp && exp > Date.now()) return false;
      mem.locks.set(k, Date.now() + px);
      mem.data.set(k, v);
      return true;
    },
    del: async (k) => {
      mem.locks.delete(k);
      mem.data.delete(k);
    },
  };
}

let _store: Store | null = null;
export function getStore(): Store {
  if (!_store) {
    _store = process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN ? redisStore() : memoryStore();
  }
  return _store;
}
/** For tests: drop the cached store so a fresh memory store is picked up. */
export function _resetStoreForTests() {
  _store = null;
  (globalThis as unknown as { __cwcfMem?: unknown }).__cwcfMem = undefined;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function readGame(): Promise<Game> {
  const g = (await getStore().get("game")) as Game | null;
  return g ?? emptyGame();
}

/** Lock, read, apply fn, bump version, write, release. Retries 10x at 50ms. */
export async function mutate<T>(fn: (g: Game) => T): Promise<T> {
  const store = getStore();
  const owner = newId();
  let locked = false;
  for (let i = 0; i < 10; i++) {
    if (await store.setNx("game:lock", owner, 2000)) {
      locked = true;
      break;
    }
    await sleep(50);
  }
  if (!locked) throw new ApiError(503, "Server busy, try again");
  try {
    const game = await readGame();
    const result = fn(game);
    const isNoop = typeof result === "object" && result !== null && (result as { __noop?: boolean }).__noop === true;
    if (!isNoop) {
      game.version += 1;
      await store.set("game", game);
    }
    return result;
  } finally {
    const cur = await store.get("game:lock");
    if (cur === owner) await store.del("game:lock");
  }
}

export async function touchChecker() {
  await getStore().set("checker:lastSeen", Date.now());
}
export async function checkerLastSeen(): Promise<number> {
  const v = await getStore().get("checker:lastSeen");
  return typeof v === "number" ? v : Number(v) || 0;
}
export { NOOP };
