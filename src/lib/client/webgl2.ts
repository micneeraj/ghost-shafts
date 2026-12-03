"use client";

/** Client-only WebGL2 capability probe. Memoized; safe to call in effects. */
let cached: boolean | null = null;

export function hasWebGL2(): boolean {
  if (cached !== null) return cached;
  try {
    if (typeof document === "undefined") return false;
    const canvas = document.createElement("canvas");
    cached = canvas.getContext("webgl2") !== null;
  } catch {
    cached = false;
  }
  return cached;
}

/** Test hook: forget the memoized result. */
export function resetWebGL2Probe(): void {
  cached = null;
}
