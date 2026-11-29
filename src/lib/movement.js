// Movement analysis: function bodies implemented with Codex; see prompt_log.md.
// Claude wrote the original doc comments and signatures (the contract).
// Everything here is pure: no fetch, no React, no Date.now(). That keeps it easy to test
// and to explain.
//
// Conventions
//   margin = home score − away score (a positive margin means the home team won)
//   p      = a probability in [0, 1]   (Kalshi cents / 100)
//   Spread strikes are always x.5 and NFL margins are integers, so "> k" and "≥ k+0.5" mean
//   the same thing and there is no push.

/**
 * Turn one hour's spread markets into a cumulative ladder on the home-margin axis.
 *
 * Each Kalshi spread market reads "TEAM wins by over STRIKE points".
 *   - home team, strike k, price c  ->  P(margin >  k) = c/100
 *   - away team, strike k, price c  ->  P(margin < −k) = c/100,  i.e.  P(margin > −k) = 1 − c/100
 * Skip markets whose cents is null (no quote yet at that hour).
 *
 * @param {{team: string, strike: number, cents: number|null}[]} spreads
 * @param {string} home  home team code, e.g. 'HOU'
 * @returns {{margin: number, p: number}[]}  p = P(margin > margin), sorted by margin ascending
 *
 * @example
 * toMarginLadder([{team:'HOU', strike:3.5, cents:40}, {team:'BAL', strike:3.5, cents:30}], 'HOU')
 * // -> [{margin:-3.5, p:0.70}, {margin:3.5, p:0.40}]
 */
export function toMarginLadder(spreads, home) {
  return spreads
    .filter(({ cents }) => cents !== null)
    .map(({ team, strike, cents }) => ({
      margin: team === home ? strike : -strike,
      p: team === home ? cents / 100 : 1 - cents / 100,
    }))
    .sort((a, b) => a.margin - b.margin);
}

/**
 * Cumulative ladder -> probability of each margin bucket.
 *
 * Buckets lie between consecutive ladder margins, plus the two tails:
 *   (−∞, m0], (m0, m1], ..., (m_last, +∞)
 * P(bucket (a, b]) = P(margin > a) − P(margin > b).
 *
 * Real ladders are noisy. P(margin > m) SHOULD be non-increasing in m, but stale or wide
 * quotes break that, and a naive difference then goes negative. Decide how to repair this
 * (and justify the choice in the README). Whatever you choose, the output must:
 *   - contain no negative p
 *   - sum to 1
 *   - equal the plain differences when the input is already non-increasing
 *
 * @param {{margin: number, p: number}[]} ladder  sorted ascending (from toMarginLadder)
 * @returns {{lo: number, hi: number, p: number}[]}  lo = -Infinity / hi = Infinity on the tails
 */
export function marginPmf(ladder) {
  if (ladder.length === 0) return [];

  const buckets = [];
  let lo = -Infinity;
  let previousP = 1;
  for (const { margin, p } of ladder) {
    // A running minimum prevents noisy quotes from creating negative mass.
    const repairedP = Math.min(previousP, p);
    buckets.push({ lo, hi: margin, p: previousP - repairedP });
    lo = margin;
    previousP = repairedP;
  }
  buckets.push({ lo, hi: Infinity, p: previousP });
  return buckets;
}

/**
 * P(home team wins), implied by the spread ladder alone.
 * Win = margin ≥ 1 = margin > 0.5. If the ladder has a 0.5 rung, use it. If not, estimate
 * from the rungs on either side (choose a method and explain it). Return null if the
 * ladder can't support an estimate (for example, all rungs on one side of 0.5).
 *
 * Compare the result with the moneyline price: the UI plots ML − this as the "consistency gap".
 *
 * @param {{margin: number, p: number}[]} ladder
 * @returns {number|null}
 */
export function impliedWinProb(ladder) {
  const exact = ladder.find(({ margin }) => margin === 0.5);
  if (exact) return exact.p;

  for (let i = 1; i < ladder.length; i++) {
    const left = ladder[i - 1];
    const right = ladder[i];
    if (left.margin < 0.5 && right.margin > 0.5) {
      const fraction = (0.5 - left.margin) / (right.margin - left.margin);
      return left.p + fraction * (right.p - left.p);
    }
  }
  return null;
}

/**
 * The market's implied spread: the margin m where P(margin > m) crosses 0.5.
 * Interpolate between the two rungs that straddle 0.5. Return null if no pair straddles it.
 *
 * @param {{margin: number, p: number}[]} ladder
 * @returns {number|null}  e.g. 2.8 means "home team favored by about 2.8"
 */
export function medianMargin(ladder) {
  for (let i = 1; i < ladder.length; i++) {
    const left = ladder[i - 1];
    const right = ladder[i];
    if ((left.p - 0.5) * (right.p - 0.5) <= 0) {
      // A flat 50% segment has many solutions; choose its left endpoint.
      if (left.p === right.p) return left.margin;
      const fraction = (0.5 - left.p) / (right.p - left.p);
      return left.margin + fraction * (right.margin - left.margin);
    }
  }
  return null;
}

/**
 * Find "steam": moves of at least minCents within at most windowHours.
 * series[i] is a price in cents at hour i (null = no data yet). Return the moves sorted by
 * size, largest first. Two reported moves must not overlap (the same hours can't be
 * counted twice).
 *
 * @param {(number|null)[]} series
 * @param {{windowHours?: number, minCents?: number}} [opts]
 * @returns {{start: number, end: number, from: number, to: number, change: number}[]}
 *          start/end are indexes into series; change = to − from (signed)
 */
export function steam(series, { windowHours = 3, minCents = 4 } = {}) {
  const moves = [];
  for (let start = 0; start < series.length; start++) {
    if (series[start] === null) continue;

    let best = null;
    const last = Math.min(series.length - 1, start + windowHours);
    for (let end = start + 1; end <= last; end++) {
      if (series[end] === null) continue;
      const change = series[end] - series[start];
      // Keep the earliest endpoint when two changes have equal magnitude.
      if (best === null || Math.abs(change) > Math.abs(best.change)) {
        best = { start, end, from: series[start], to: series[end], change };
      }
    }
    if (best !== null && Math.abs(best.change) >= minCents) {
      moves.push(best);
      start = best.end; // The loop advances to the hour after this move ends.
    }
  }
  return moves.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
}
