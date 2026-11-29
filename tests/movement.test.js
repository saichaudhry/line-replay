// Tests for src/lib/movement.js.
// Claude wrote the original spec tests. Codex enabled them as each function was
// implemented and added edge cases; see prompt_log.md for authorship.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMarginLadder, marginPmf, impliedWinProb, medianMargin, steam } from '../src/lib/movement.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const sum = (xs) => xs.reduce((s, x) => s + x.p, 0);

test('toMarginLadder: away-team strikes flip to the negative side of the home axis', () => {
  const ladder = toMarginLadder(
    [
      { team: 'HOU', strike: 3.5, cents: 40 },
      { team: 'BAL', strike: 3.5, cents: 30 },
      { team: 'HOU', strike: 7.5, cents: null },
    ],
    'HOU',
  );
  assert.deepEqual(ladder.map((r) => r.margin), [-3.5, 3.5]);
  close(ladder[0].p, 0.7);
  close(ladder[1].p, 0.4);
});

test('marginPmf: clean ladder gives plain differences and sums to 1', () => {
  const pmf = marginPmf([
    { margin: -3.5, p: 0.7 },
    { margin: 3.5, p: 0.4 },
  ]);
  assert.equal(pmf.length, 3);
  close(pmf[0].p, 0.3); // (−∞, −3.5]
  close(pmf[1].p, 0.3); // (−3.5, 3.5]
  close(pmf[2].p, 0.4); // (3.5, ∞)
  assert.equal(pmf[0].lo, -Infinity);
  assert.equal(pmf[2].hi, Infinity);
});

test('marginPmf: a non-monotone (noisy) ladder still yields no negatives and sums to 1', () => {
  const pmf = marginPmf([
    { margin: 1.5, p: 0.5 },
    { margin: 2.5, p: 0.55 }, // stale quote: higher than the rung below it
    { margin: 6.5, p: 0.3 },
  ]);
  assert.ok(pmf.every((b) => b.p >= 0), JSON.stringify(pmf));
  close(sum(pmf), 1);
});

test('marginPmf: empty input has no buckets; one rung divides the two tails', () => {
  assert.deepEqual(marginPmf([]), []);
  assert.deepEqual(marginPmf([{ margin: 3.5, p: 0.25 }]), [
    { lo: -Infinity, hi: 3.5, p: 0.75 },
    { lo: 3.5, hi: Infinity, p: 0.25 },
  ]);
});

test('marginPmf: running minimum repairs repeated rises without changing the ladder', () => {
  const ladder = Object.freeze([
    Object.freeze({ margin: -3.5, p: 0.5 }),
    Object.freeze({ margin: -0.5, p: 0.75 }),
    Object.freeze({ margin: 3.5, p: 0.625 }),
    Object.freeze({ margin: 7.5, p: 0.25 }),
  ]);
  assert.deepEqual(marginPmf(ladder), [
    { lo: -Infinity, hi: -3.5, p: 0.5 },
    { lo: -3.5, hi: -0.5, p: 0 },
    { lo: -0.5, hi: 3.5, p: 0 },
    { lo: 3.5, hi: 7.5, p: 0.25 },
    { lo: 7.5, hi: Infinity, p: 0.25 },
  ]);
});

test('impliedWinProb uses the 0.5 rung when present, interpolates otherwise', () => {
  close(impliedWinProb([{ margin: -0.5, p: 0.6 }, { margin: 0.5, p: 0.55 }, { margin: 1.5, p: 0.5 }]), 0.55);
  const est = impliedWinProb([{ margin: -1.5, p: 0.62 }, { margin: 1.5, p: 0.5 }]);
  close(est, 0.54);
  assert.equal(impliedWinProb([{ margin: 3.5, p: 0.4 }, { margin: 7.5, p: 0.2 }]), null);
});

test('impliedWinProb: no extrapolation, and a zero-valued exact rung is valid', () => {
  assert.equal(impliedWinProb([]), null);
  assert.equal(impliedWinProb([{ margin: -3.5, p: 0.9 }, { margin: -0.5, p: 0.6 }]), null);
  assert.equal(impliedWinProb([{ margin: 0.5, p: 0 }]), 0);
  close(impliedWinProb([
    { margin: -7.5, p: 0.9 },
    { margin: -0.5, p: 0.6 },
    { margin: 1.5, p: 0.4 },
    { margin: 7.5, p: 0.1 },
  ]), 0.5);
});

test('medianMargin interpolates where the ladder crosses 50%', () => {
  close(medianMargin([{ margin: 1.5, p: 0.6 }, { margin: 3.5, p: 0.4 }]), 2.5);
  assert.equal(medianMargin([{ margin: 1.5, p: 0.3 }]), null);
});

test('medianMargin: requires a pair and handles exact endpoints and flat 50% segments', () => {
  assert.equal(medianMargin([]), null);
  assert.equal(medianMargin([{ margin: 1.5, p: 0.5 }]), null);
  assert.equal(medianMargin([{ margin: 1.5, p: 0.7 }, { margin: 3.5, p: 0.6 }]), null);
  assert.equal(medianMargin([{ margin: 1.5, p: 0.4 }, { margin: 3.5, p: 0.3 }]), null);
  assert.equal(medianMargin([{ margin: 1.5, p: 0.6 }, { margin: 3.5, p: 0.5 }]), 3.5);
  assert.equal(medianMargin([{ margin: 1.5, p: 0.5 }, { margin: 3.5, p: 0.5 }]), 1.5);
  close(medianMargin([{ margin: 1.5, p: 0.8 }, { margin: 5.5, p: 0.4 }]), 4.5);
});

test('steam finds a real jump and ignores small noise', () => {
  assert.deepEqual(steam([50, 51, 50, 51, 50], { windowHours: 2, minCents: 4 }), []);
  const moves = steam([null, 73, 73, 73, 83, 83], { windowHours: 1, minCents: 4 });
  assert.equal(moves.length, 1);
  assert.equal(moves[0].change, 10);
  assert.equal(moves[0].from, 73);
  assert.equal(moves[0].to, 83);
});

test('steam: biggest changes, signed direction, size ordering, and no shared hours', () => {
  assert.deepEqual(steam([50, 54, 60, 70, 55, 50], { windowHours: 2, minCents: 4 }), [
    { start: 3, end: 5, from: 70, to: 50, change: -20 },
    { start: 0, end: 2, from: 50, to: 60, change: 10 },
  ]);
});

test('steam: null gaps keep their elapsed hours and exact thresholds count', () => {
  const series = [null, 50, null, 54];
  assert.deepEqual(steam(series, { windowHours: 1, minCents: 4 }), []);
  assert.deepEqual(steam(series, { windowHours: 2, minCents: 4 }), [
    { start: 1, end: 3, from: 50, to: 54, change: 4 },
  ]);
  assert.deepEqual(steam([]), []);
  assert.deepEqual(steam([null, null]), []);
  assert.deepEqual(steam([50]), []);
  assert.deepEqual(steam([50, 60], { windowHours: 0 }), []);
});

test('steam: defaults, zero prices, and earliest endpoint for equally large moves', () => {
  assert.deepEqual(steam([0, null, null, 4]), [
    { start: 0, end: 3, from: 0, to: 4, change: 4 },
  ]);
  assert.deepEqual(steam([50, 55, 45], { windowHours: 2 }), [
    { start: 0, end: 1, from: 50, to: 55, change: 5 },
  ]);
});
