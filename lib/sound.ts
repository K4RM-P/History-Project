"use client";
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
