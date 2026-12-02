const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const timeFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });

export const fmtDay = (iso) => (iso ? dayFmt.format(new Date(iso)) : 'TBD');
export const fmtHour = (ts) => timeFmt.format(new Date(ts * 1000));
export const fmtPct = (x, digits = 0) => (x === null || x === undefined ? '–' : `${x.toFixed(digits)}%`);
export const fmtSigned = (x, digits = 1) => (x === null || x === undefined ? '–' : `${x > 0 ? '+' : ''}${x.toFixed(digits)}`);

/** Label for a margin bucket (lo, hi] of integer margins, e.g. (2.5, 6.5] -> "+3 to +6". */
export function bucketLabel({ lo, hi }) {
  const s = (n) => (n > 0 ? `+${n}` : `${n}`);
  if (lo === -Infinity) return `≤ ${s(Math.floor(hi))}`;
  if (hi === Infinity) return `≥ ${s(Math.ceil(lo))}`;
  const a = Math.ceil(lo);
  const b = Math.floor(hi);
  return a === b ? s(a) : `${s(a)} to ${s(b)}`;
}

/**
 * A price in cents as American odds: 60¢ -> -150, 40¢ -> +150, 50¢ -> -100.
 * Null outside 1–99¢, where the odds are undefined or meaningless.
 */
export function americanOdds(cents) {
  if (cents === null || cents === undefined || !(cents >= 1 && cents <= 99)) return null;
  const p = cents / 100;
  return p >= 0.5 ? -Math.round((100 * p) / (1 - p)) : Math.round((100 * (1 - p)) / p);
}
export const fmtOdds = (cents) => {
  const o = americanOdds(cents);
  return o === null ? '–' : o > 0 ? `+${o}` : `−${-o}`;
};
export const fmtCents = (c) => (c === null || c === undefined ? '–' : `${Math.round(c)}¢`);
