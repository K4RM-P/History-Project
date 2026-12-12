"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, getTabToken, setToken } from "@/lib/client";

export default function JoinPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const joinKey = useRef("");

  // Only this tab's own team counts, so a second window in the same browser can register another team.
  useEffect(() => {
    if (getTabToken("team")) router.replace("/team");
  }, [router]);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setErr("");
    joinKey.current ||= Math.random().toString(36).slice(2) + Date.now().toString(36);
    const r = await api<{ token: string }>("/api/team/join", "POST", { name, joinKey: joinKey.current });
    setBusy(false);
    submitting.current = false;
    if (r.ok) {
      setToken("team", r.data.token);
      router.replace("/team");
    } else setErr(r.data.error ?? "Could not join");
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={join} className="manila w-full max-w-md rotate-[-1deg] rounded-md border-2 border-black/40 p-6 shadow-2xl">
        <div className="mb-2 flex items-center justify-between">
          <span className="stamp-text text-xl">Classified</span>
          <span className="text-sm text-black/60">FORM 27-B</span>
        </div>
        <h1 className="font-stamp text-4xl tracking-wide">Register your unit</h1>
        <p className="mt-1 text-black/70">Agents, state your codename.</p>
        <label className="mt-5 block text-sm uppercase tracking-widest text-black/70">Unit name</label>
        <input
          autoFocus
          maxLength={20}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="terminal mt-1 w-full rounded border-2 border-black/60 px-3 py-3 text-2xl outline-none"
          placeholder="e.g. The Mounties"
        />
        <div className="mt-1 text-right text-xs text-black/50">{name.length}/20</div>
        {err && <p className="mt-2 font-stamp text-xl tracking-wide text-red-700">{err}</p>}
        <button disabled={busy || !name.trim()} className="mt-4 w-full rounded bg-stamp py-3 font-stamp text-2xl tracking-widest text-white shadow transition active:scale-95 disabled:opacity-40">
          {busy ? "FILING…" : "JOIN THE OPERATION"}
        </button>
      </form>
    </main>
  );
}
