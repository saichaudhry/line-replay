// Movement analysis uses only the data passed into these functions.
//
// Conventions:
// - Margin = home score minus away score.
// - Probabilities range from 0 to 1.
// - Ladder entries represent P(margin > entry.margin).
// - Ladder inputs are sorted by margin, lowest first.

/**
 * Estimate a value between two known points.
 * When both x coordinates are equal, use the first value.
 */
function interpolate(target, x1, y1, x2, y2) {
  if (x1 === x2) return y1;

  const weight = (target - x1) / (x2 - x1);
  return y1 * (1 - weight) + y2 * weight;
}

/**
 * Convert spread quotes into probabilities on the home-margin scale.
 * Quotes without a price are excluded.
 */
export function toMarginLadder(spreads, home) {
  const ladder = [];

  for (const quote of spreads) {
    if (quote.cents === null) continue;

    const probability = quote.cents / 100;
    const isHome = quote.team === home;

    ladder.push({
      margin: isHome ? quote.strike : -quote.strike,
      p: isHome ? probability : 1 - probability,
    });
  }

  ladder.sort((first, second) => first.margin - second.margin);
  return ladder;
}

/**
 * Convert cumulative probabilities into margin buckets.
 *
 * Repair inconsistent quotes by capping each probability at the
 * previous repaired probability. Differences then stay nonnegative.
 * Include both tails so the bucket probabilities sum to 1.
 */
export function marginPmf(ladder) {
  if (!ladder.length) return [];

  const boundaries = [-Infinity];
  const probabilities = [1];

  for (const entry of ladder) {
    const ceiling = probabilities[probabilities.length - 1];

    boundaries.push(entry.margin);
    probabilities.push(Math.min(entry.p, ceiling));
  }

  boundaries.push(Infinity);
  probabilities.push(0);

  return boundaries.slice(1).map((upperBound, index) => ({
    lo: boundaries[index],
    hi: upperBound,
    p: probabilities[index] - probabilities[index + 1],
  }));
}

/**
 * Estimate the home team's chance of winning.
 *
 * An integer home margin above 0.5 means a home win.
 * Use that exact quote when available; otherwise interpolate
 * between the surrounding quotes. Do not extrapolate.
 */
export function impliedWinProb(ladder) {
  const winningMargin = 0.5;
  const exactQuote = ladder.find(
    (entry) => entry.margin === winningMargin
  );

  if (exactQuote) return exactQuote.p;

  const upperIndex = ladder.findIndex(
    (entry) => entry.margin > winningMargin
  );

  if (upperIndex <= 0) return null;

  const lower = ladder[upperIndex - 1];
  const upper = ladder[upperIndex];

  return interpolate(
    winningMargin,
    lower.margin,
    lower.p,
    upper.margin,
    upper.p
  );
}

/**
 * Find the margin where the cumulative probability reaches 50%.
 *
 * Use the first pair spanning 50%. A flat segment at 50%
 * returns its left endpoint. Return null without a spanning pair.
 */
export function medianMargin(ladder) {
  const midpoint = 0.5;

  for (let index = 0; index + 1 < ladder.length; index += 1) {
    const first = ladder[index];
    const second = ladder[index + 1];

    const minimum = Math.min(first.p, second.p);
    const maximum = Math.max(first.p, second.p);

    if (midpoint < minimum || midpoint > maximum) continue;

    return interpolate(
      midpoint,
      first.p,
      first.margin,
      second.p,
      second.margin
    );
  }

  return null;
}

/**
 * Detect significant price changes within a rolling time window.
 *
 * Scan chronologically. For each starting hour, choose the largest
 * absolute change within the window. Equal changes keep the earliest
 * endpoint. After accepting a move, resume after its ending hour.
 *
 * Null prices cannot be endpoints. Missing prices inside a window
 * do not prevent a move from being detected.
 */
export function steam(
  series,
  { windowHours = 3, minCents = 4 } = {}
) {
  const detected = [];
  let cursor = 0;

  while (cursor < series.length) {
    const initialPrice = series[cursor];

    if (initialPrice === null) {
      cursor += 1;
      continue;
    }

    const windowEnd = Math.min(
      cursor + windowHours,
      series.length - 1
    );

    let strongestEnd = -1;
    let strongestChange = 0;

    for (let hour = cursor + 1; hour <= windowEnd; hour += 1) {
      const price = series[hour];
      if (price === null) continue;

      const difference = price - initialPrice;
      const isStronger =
        Math.abs(difference) > Math.abs(strongestChange);

      if (strongestEnd === -1 || isStronger) {
        strongestEnd = hour;
        strongestChange = difference;
      }
    }

    const qualifies =
      strongestEnd !== -1 &&
      Math.abs(strongestChange) >= minCents;

    if (!qualifies) {
      cursor += 1;
      continue;
    }

    detected.push({
      start: cursor,
      end: strongestEnd,
      from: initialPrice,
      to: series[strongestEnd],
      change: strongestChange,
    });

    cursor = strongestEnd + 1;
  }

  return detected.sort(
    (first, second) =>
      Math.abs(second.change) - Math.abs(first.change)
  );
}
