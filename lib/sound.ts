"use client";
import { CASE_DUR, CASE_START, DIAL_LOCKS, OPEN_AT, VAULT_START, END } from "./finaleTimeline";

let ctx: AudioContext | null = null;

export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume();
  } catch {}
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "square", vol = 0.2, endFreq?: number) {
  if (!ctx) return;
  const t0 = ctx.currentTime + start;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export function stampSound() {
  tone(140, 0, 0.18, "sine", 0.7, 45);
  tone(90, 0, 0.12, "triangle", 0.5, 40);
  tone(1800, 0, 0.03, "square", 0.1);
}
export function fanfareSound() {
  const n = [523, 659, 784, 1047, 784, 1047, 1319];
  n.forEach((f, i) => tone(f, i * 0.14, i === n.length - 1 ? 0.8 : 0.16, "sawtooth", 0.18));
}
export function beepSound() {
  tone(880, 0, 0.12, "square", 0.25);
  tone(1175, 0.15, 0.15, "square", 0.25);
}
export function buzzSound() {
  tone(110, 0, 0.25, "sawtooth", 0.25);
}

function noise(start: number, dur: number, vol: number, freq: number, kind: BiquadFilterType = "lowpass") {
  if (!ctx) return;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = kind;
  f.frequency.value = freq;
  const g = ctx.createGain();
  const t0 = ctx.currentTime + start;
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t0);
}

/** ~15 s generated score synced to lib/finaleTimeline.ts: tension, four case slams, vault clicks, boom, fanfare. */
export function finaleMusic() {
  unlockAudio();
  if (!ctx) return;
  const sec = (ms: number) => ms / 1000;
  // intro: radar ping + typewriter ticks
  tone(1200, 0.05, 0.7, "sine", 0.15, 600);
  for (let t = 0.25; t < 1.8; t += 0.07) tone(1400 + Math.random() * 400, t, 0.02, "square", 0.05);
  // drone + riser
  tone(55, 0, 9.2, "sawtooth", 0.09);
  tone(110, 0, 9.2, "triangle", 0.07);
  tone(220, sec(VAULT_START) - 0.6, 2.7, "sawtooth", 0.1, 2600);
  noise(sec(VAULT_START) - 0.6, 2.6, 0.12, 3000, "highpass");
  // heartbeat + arpeggio under the four cases
  for (let t = sec(CASE_START); t < sec(VAULT_START); t += 0.5) tone(120, t, 0.16, "sine", 0.45, 40);
  const chord = [220, 261.63, 329.63, 440];
  for (let i = 0; i < (sec(VAULT_START) - sec(CASE_START)) / 0.125; i++) {
    const t = sec(CASE_START) + i * 0.125;
    const ci = Math.min(3, Math.floor((t - sec(CASE_START)) / sec(CASE_DUR)));
    tone(chord[i % 4] * Math.pow(2, (ci * 2) / 12), t, 0.1, "square", 0.035);
  }
  // case slams
  for (let c = 0; c < 4; c++) {
    const t = sec(CASE_START) + c * sec(CASE_DUR);
    const k = Math.pow(2, (c * 2) / 12);
    tone(150, t, 0.3, "sine", 0.85, 38);
    tone(2200, t, 0.03, "square", 0.15);
    noise(t, 0.3, 0.35, 900);
    [220, 277.18, 329.63, 440].forEach((f) => tone(f * k, t + 0.05, 1.2, "triangle", 0.07));
    tone(880 * k, t + 0.35, 0.4, "sine", 0.1); // digit "ding"
  }
  // vault dial clicks
  DIAL_LOCKS.forEach((ms, i) => {
    const t = sec(VAULT_START + ms);
    tone(2400 + i * 350, t, 0.05, "square", 0.2);
    tone(180, t, 0.12, "sine", 0.45, 80);
  });
  // boom + vault opening + crash
  const o = sec(OPEN_AT);
  tone(90, o, 1.4, "sine", 0.95, 24);
  noise(o, 1.6, 0.5, 500);
  noise(o, 2.4, 0.22, 5000, "highpass");
  tone(60, o, 0.9, "sawtooth", 0.25, 30);
  // fanfare
  [440, 554.37, 659.25, 880].forEach((f) => tone(f, o + 0.02, 1.5, "sawtooth", 0.11));
  [[659.25, 0.2], [880, 0.5], [1108.73, 0.8], [1318.51, 1.1]].forEach(([f, d]) => tone(f, o + d, 0.34, "sawtooth", 0.14));
  const big = o + 1.6;
  [220, 329.63, 440, 554.37, 659.25, 880].forEach((f) => tone(f, big, sec(END) - big - 0.05 + 0.5, "sawtooth", 0.07));
  tone(110, big, 2.4, "sine", 0.35);
  noise(big, 1.2, 0.18, 6000, "highpass");
  // sparkles
  const sc = [1318.51, 1567.98, 1760, 2093, 2637];
  for (let t = big; t < sec(END); t += 0.11) tone(sc[Math.floor(Math.random() * sc.length)], t, 0.18, "sine", 0.04);
}

// ---- Wheel of Fortune sounds ----
export function tickSound() {
  tone(1900, 0, 0.025, "square", 0.12);
  tone(260, 0, 0.04, "triangle", 0.2, 140);
}
export function dramaSound() {
  tone(110, 0, 0.9, "sawtooth", 0.28, 45);
  tone(55, 0, 1.1, "sine", 0.7, 30);
  noise(0, 0.8, 0.25, 1200);
  [330, 415, 494].forEach((f, i) => tone(f, 0.05 + i * 0.1, 0.9, "triangle", 0.12));
}
export function winTwistSound() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.25, "triangle", 0.2));
}
/** Two-tone siren for ~4 s. */
export function sirenSound(seconds = 4) {
  if (!ctx) return;
  for (let t = 0; t < seconds; t += 0.8) {
    tone(620, t, 0.4, "sawtooth", 0.22, 900);
    tone(900, t + 0.4, 0.4, "sawtooth", 0.22, 620);
  }
}
