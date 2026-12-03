// Small pure helpers for the candle chart: round axis ticks and the zoom/pan window.
// Drafted by Claude (see prompt_log.md). Tested in tests/chart.test.js.

/** Round tick values covering [lo, hi], roughly `count` of them, on a 1/2/2.5/5 × 10^k step. */
export function niceTicks(lo, hi, count = 4) {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

/** The window first shown for n candles: all of them, or the latest `max`. Half-open [a, b). */
export function initialView(n, max = 90) {
  return [Math.max(0, n - max), n];
}

/**
 * Zoom [a, b) of n candles by `factor` (< 1 zooms in) around `anchor`, a 0..1 position inside the
 * window (where the pointer is). Keeps at least `min` candles and stays inside [0, n).
 */
export function zoomView([a, b], n, factor, anchor = 0.5, min = 10) {
  const width = b - a;
  const next = Math.min(n, Math.max(Math.min(min, n), Math.round(width * factor)));
  const pivot = a + width * anchor;
  let start = Math.round(pivot - next * anchor);
  start = Math.max(0, Math.min(n - next, start));
  return [start, start + next];
}

/** Slide [a, b) by `delta` candles (negative = earlier), clamped to [0, n). */
export function panView([a, b], n, delta) {
  const shift = Math.max(-a, Math.min(n - b, Math.round(delta)));
  return [a + shift, b + shift];
}

/**
 * A one-line summary when a market barely moved in the window (range of at most `flat` cents), so
 * the drawer can explain a flat chart instead of just drawing one. Null when the market moved.
 * @returns {{lo:number, hi:number, volume:number, longShot:boolean}|null}
 */
export function quietMarket(candles, flat = 2) {
  if (!candles?.length) return null;
  const lo = Math.min(...candles.map((k) => k.l));
  const hi = Math.max(...candles.map((k) => k.h));
  if (hi - lo > flat) return null;
  const volume = candles.reduce((sum, k) => sum + k.v, 0);
  return { lo, hi, volume, longShot: hi <= 5 || lo >= 95 };
}
