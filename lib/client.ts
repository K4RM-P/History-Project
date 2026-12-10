"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { StateView } from "./types";

const KEY = "cwcf_token";
export const getToken = () => (typeof window === "undefined" ? null : localStorage.getItem(KEY));
export const setToken = (t: string) => localStorage.setItem(KEY, t);
export const clearToken = () => localStorage.removeItem(KEY);

export interface ApiResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T & { error?: string; message?: string };
}

export async function api<T = Record<string, unknown>>(path: string, method: "GET" | "POST" = "POST", payload?: unknown): Promise<ApiResult<T>> {
  const token = getToken();
  try {
    const res = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: method === "POST" ? JSON.stringify(payload ?? {}) : undefined,
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Network error, try again" } as ApiResult<T>["data"] };
  }
}

/** Poll /api/state every 1s (5s if the tab is hidden). Bad token -> back to the access screen. */
export function useGameState<R extends StateView["role"]>(role: R) {
  const router = useRouter();
  const [state, setState] = useState<Extract<StateView, { role: R }> | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const fails = useRef(0);
  const alive = useRef(true);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    alive.current = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (!getToken()) {
        router.replace("/");
        return;
      }
      const r = await api<StateView>("/api/state", "GET");
      if (!alive.current) return;
      if (r.status === 401) {
        clearToken();
        router.replace("/");
        return;
      }
      if (r.ok) {
        fails.current = 0;
        setReconnecting(false);
        if (r.data.role !== role) {
          router.replace(`/${r.data.role}`);
          return;
        }
        setState(r.data as Extract<StateView, { role: R }>);
      } else {
        fails.current += 1;
        if (fails.current >= 3) setReconnecting(true);
      }
      timer = setTimeout(poll, document.hidden ? 5000 : 1000);
    };
    poll();
    return () => {
      alive.current = false;
      clearTimeout(timer);
    };
  }, [role, router, tick]);

  return { state, reconnecting, refresh };
}
