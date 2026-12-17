// Client-safe wheel maths. Every screen derives the rotation from server timestamps, so animations never drift
// and a refreshed screen resumes exactly where the wheel is.
import type { WheelSlice } from "./types";

export const easeOutQuart = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 4);

/** Wheel rotation (deg, clockwise) at `serverNow` for a spin that began at `spunAt`. */
export function rotationAt(serverNow: number, spunAt: number, spinMs: number, finalRot: number) {
  return finalRot * easeOutQuart((serverNow - spunAt) / spinMs);
}

/** Which slice is under the pointer (top) when the wheel is rotated `rot` degrees clockwise. */
export function sliceAtRotation(slices: WheelSlice[], rot: number): number {
  const a = (((-rot) % 360) + 360) % 360;
  const i = slices.findIndex((s) => a >= s.startDeg && a < s.startDeg + s.sweepDeg);
  return i < 0 ? slices.length - 1 : i;
}
