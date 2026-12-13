"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { StateView } from "./types";

export type Role = StateView["role"];

// One token per role, so a host and a checker tab in the same browser never overwrite each other.
// sessionStorage is per tab (several team windows in one browser stay separate and survive a refresh);
// localStorage is the fallback so a closed-and-reopened tab can still get back in.
const key = (role: Role) => `cwcf_token_${role}`;
const LAST_ROLE = "cwcf_last_role";
const LEGACY_KEY = "cwcf_token";

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback; // storage blocked (private mode, kiosk policies)
  }
}
const ss = () => (typeof window === "undefined" ? null : safe(() => window.sessionStorage, null));
const ls = () => (typeof window === "undefined" ? null : safe(() => window.localStorage, null));

/** Token for this tab only (no cross-tab fallback). */
export const getTabToken = (role: Role) => safe(() => ss()?.getItem(key(role)) ?? null, null);
/** Token for this tab, falling back to the last one saved in this browser. */
export const getToken = (role: Role) => getTabToken(role) ?? safe(() => ls()?.getItem(key(role)) ?? null, null);
export function setToken(role: Role, t: string) {
  safe(() => {
    ss()?.setItem(key(role), t);
    ss()?.setItem(LAST_ROLE, role);
  }, undefined);
  safe(() => {
    ls()?.setItem(key(role), t);
    ls()?.setItem(LAST_ROLE, role);
  }, undefined);
}
/** Forget a token, but only if it is still the one we think is bad (another tab may have saved a newer one). */
export function clearToken(role: Role, onlyIf?: string | null) {
  for (const s of [ss(), ls()]) {
    safe(() => {
      if (!s) return;
      if (onlyIf === undefined || s.getItem(key(role)) === onlyIf) s.removeItem(key(role));
    }, undefined);
  }
}
/** A token saved by the previous version of the app (one shared key), removed once read. */
export function takeLegacyToken(): string | null {
  const t = safe(() => ls()?.getItem(LEGACY_KEY) ?? null, null);
  if (t) safe(() => ls()?.removeItem(LEGACY_KEY), undefined);
  return t;
}
/** The role this tab (or, failing that, this browser) last signed in as. */
export function lastRole(): Role | null {
  const r = safe(() => ss()?.getItem(LAST_ROLE) ?? ls()?.getItem(LAST_ROLE) ?? null, null);
  return r === "host" || r === "checker" || r === "team" ? r : null;
}

export interface ApiResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T & { error?: string; message?: string; code?: string };
}

const TIMEOUT_MS = 10000;

/** Call the API as `role` (or with an explicit token). Never throws; network errors come back as status 0. */
export async function api<T = Record<string, unknown>>(
  path: string,
  method: "GET" | "POST" = "POST",
  payload?: unknown,
  auth?: Role | { token: string | null },
): Promise<ApiResult<T>> {
  const token = !auth ? null : typeof auth === "string" ? getToken(auth) : auth.token;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: method === "POST" ? JSON.stringify(payload ?? {}) : undefined,
      cache: "no-store",
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Network error, try again" } as ApiResult<T>["data"] };
  } finally {
    clearTimeout(timer);
  }
}

/** True only for our own "token is not valid" answer (not a Wi-Fi portal, proxy or Vercel login page). */
export const isBadToken = (r: ApiResult<unknown>) => r.status === 401 && r.data?.code === "bad_token";

// A token must be rejected this many times in a row, over at least this long, before we sign out.
const KICK_AFTER_FAILS = 4;
const KICK_AFTER_MS = 6000;

/** Poll /api/state every 1s (5s if the tab is hidden). Only a repeatedly rejected token goes back to the access screen. */
export function useGameState<R extends Role>(role: R) {
  const router = useRouter();
  const [state, setState] = useState<Extract<StateView, { role: R }> | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [lastError, setLastError] = useState("");
  const [offlineSince, setOfflineSince] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false; // per effect run, so a refresh() never leaves an old polling loop running
    let timer: ReturnType<typeof setTimeout> | undefined;
    let fails = 0;
    let badSince: number | null = null;
    let badCount = 0;

    const poll = async () => {
      const token = getToken(role);
      if (!token) {
        router.replace("/");
        return;
      }
      const r = await api<StateView>("/api/state", "GET", undefined, { token });
      if (cancelled) return;
      if (isBadToken(r)) {
        badSince ??= Date.now();
        badCount += 1;
        if (badCount >= KICK_AFTER_FAILS && Date.now() - badSince >= KICK_AFTER_MS) {
          clearToken(role, token);
          router.replace("/");
          return;
        }
      } else {
        badSince = null;
        badCount = 0;
      }
      if (r.ok && r.data && typeof r.data === "object" && "role" in r.data) {
        fails = 0;
        setReconnecting(false);
        setLastError("");
        setOfflineSince(null);
        if (r.data.role !== role) {
          setToken(r.data.role, token); // file the token under the role it actually belongs to
          router.replace(`/${r.data.role}`);
          return;
        }
        setState(r.data as Extract<StateView, { role: R }>);
      } else {
        fails += 1;
        setLastError(r.data?.error ?? `Error ${r.status}`);
        setOfflineSince((s) => s ?? Date.now());
        if (fails >= 3) setReconnecting(true);
      }
      timer = setTimeout(poll, document.hidden ? 5000 : 1000);
    };
    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [role, router, tick]);

  return { state, reconnecting, refresh, lastError, offlineSince };
}
