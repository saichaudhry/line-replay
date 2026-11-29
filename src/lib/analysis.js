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

export function steamMoves(series) {
  return attempt(() => steam(series, { windowHours: 3, minCents: 4 }));
}
