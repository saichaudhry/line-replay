// Glue between the API payload and Sai's movement.js. Runs each analysis safely so an
// unfinished or throwing function only blanks its own panel.
import { toMarginLadder, marginPmf, impliedWinProb, medianMargin, steam } from './movement.js';

export function attempt(fn) {
  try {
    return { ok: true, value: fn() };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/** Spread prices at one hour index, in the shape toMarginLadder expects. */
export function spreadsAt(game, i) {
  return game.markets
    .filter((m) => m.type === 'spread')
    .map((m) => ({ team: m.team, strike: m.strike, cents: m.series[i] }));
}

export function homeMoneyline(game) {
  return game.markets.find((m) => m.type === 'moneyline' && m.team === game.home) || null;
}

/**
 * Totals ladder at hour i: "Over X points" at c¢ is already cumulative, P(total > X) = c/100,
 * so it has the same shape as a margin ladder and Sai's marginPmf/medianMargin apply unchanged.
 */
export function totalsLadderAt(game, i) {
  return game.markets
    .filter((m) => m.type === 'total' && m.series[i] !== null && m.strike !== null)
    .map((m) => ({ margin: m.strike, p: m.series[i] / 100 }))
    .sort((a, b) => a.margin - b.margin);
}

export function analyzeTotals(game, i) {
  const ladder = totalsLadderAt(game, i);
  return { pmf: attempt(() => marginPmf(ladder)), median: attempt(() => medianMargin(ladder)), n: ladder.length };
}

/** Everything the panels need for hour i. */
export function analyzeHour(game, i) {
  const ladder = attempt(() => toMarginLadder(spreadsAt(game, i), game.home));
  if (!ladder.ok) return { ladder, pmf: ladder, win: ladder, median: ladder };
  return {
    ladder,
    pmf: attempt(() => marginPmf(ladder.value)),
    win: attempt(() => impliedWinProb(ladder.value)),
    median: attempt(() => medianMargin(ladder.value)),
  };
}

/** Ladder-implied win % for every hour (for the consistency line). */
export function impliedWinSeries(game) {
  return attempt(() =>
    game.timeline.map((_, i) => {
      const ladder = toMarginLadder(spreadsAt(game, i), game.home);
      const p = ladder.length ? impliedWinProb(ladder) : null;
      return p === null ? null : p * 100;
    }),
  );
}

export function steamMoves(series, { windowHours = 3, minCents = 4 } = {}) {
  return attempt(() => steam(series, { windowHours, minCents }));
}

/** A player's priced prop rungs as a cumulative ladder: "225+" at c¢ means P(stat > 224.5) = c/100. */
export function propLadder(rungs) {
  return rungs.filter((r) => r.cents !== null && r.cents !== undefined).map((r) => ({ margin: r.strike, p: r.cents / 100 }));
}

/**
 * The implied over/under line for a prop: where its ladder crosses 50% (Sai's medianMargin, as for
 * totals). When no pair of rungs spans 50%, say which side of the ladder the line is on instead.
 * @returns {{kind:'line', value:number}|{kind:'below'|'above', at:number}|{kind:'none'}}
 */
export function propLine(rungs) {
  const priced = rungs.filter((r) => r.cents !== null && r.cents !== undefined);
  const ladder = propLadder(rungs);
  if (!ladder.length) return { kind: 'none' };
  const median = attempt(() => medianMargin(ladder));
  if (median.ok && median.value !== null && Number.isFinite(median.value)) return { kind: 'line', value: median.value };
  if (ladder.every((r) => r.p < 0.5)) return { kind: 'below', at: priced[0].at };
  if (ladder.every((r) => r.p > 0.5)) return { kind: 'above', at: priced[priced.length - 1].at };
  return { kind: 'none' };
}

// ---- Scoring plays (ESPN) on the game-day timeline. Drafted by Claude (see prompt_log.md). ----

/** First timeline index at or after unix time t (the step whose candle contains t), clamped. */
export function idxAt(timeline, t) {
  const i = timeline.findIndex((ts) => ts >= t);
  return i === -1 ? timeline.length - 1 : i;
}

/** Score at unix time t: the latest scoring play at or before it, or null before the first score. */
export function scoreAt(plays, t) {
  let last = null;
  for (const p of plays || []) if (p.t <= t) last = p;
  return last;
}

/**
 * How the market reacted to each score: the price `before` steps ahead of the play's candle vs
 * `after` steps later (defaults: 2 min before, 3 min after, on 1-minute steps). ESPN's wallclock
 * is when the play was logged, often a minute after the market already moved, hence 2 before.
 * Prices are whatever `series` holds (home cents).
 * @returns {{play, i:number, before:number|null, after:number|null, change:number|null}[]}
 */
export function playSwings(plays, timeline, series, after = 3, beforeSteps = 2) {
  return (plays || []).map((play) => {
    const i = idxAt(timeline, play.t);
    const before = series[Math.max(0, i - beforeSteps)] ?? null;
    const later = series[Math.min(series.length - 1, i + after)] ?? null;
    return { play, i, before, after: later, change: before === null || later === null ? null : later - before };
  });
}
