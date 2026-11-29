// Tests for src/lib/movement.js.
// Claude wrote these as the spec for Sai's hand-written functions. Each one is marked
// `todo` so CI stays green while the bodies are unwritten. When a function is done,
// delete its `{ todo: ... }` argument so its test counts as a real pass or fail.
// Sai: add at least one test of your own (an edge case you thought of) and mark it in the prompt log.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMarginLadder, marginPmf, impliedWinProb, medianMargin, steam } from '../src/lib/movement.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const sum = (xs) => xs.reduce((s, x) => s + x.p, 0);

test('toMarginLadder: away-team strikes flip to the negative side of the home axis', { todo: 'Sai' }, () => {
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

test('marginPmf: clean ladder gives plain differences and sums to 1', { todo: 'Sai' }, () => {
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

test('marginPmf: a non-monotone (noisy) ladder still yields no negatives and sums to 1', { todo: 'Sai' }, () => {
  const pmf = marginPmf([
    { margin: 1.5, p: 0.5 },
    { margin: 2.5, p: 0.55 }, // stale quote: higher than the rung below it
    { margin: 6.5, p: 0.3 },
  ]);
  assert.ok(pmf.every((b) => b.p >= 0), JSON.stringify(pmf));
  close(sum(pmf), 1);
});

test('impliedWinProb uses the 0.5 rung when present, interpolates otherwise', { todo: 'Sai' }, () => {
  close(impliedWinProb([{ margin: -0.5, p: 0.6 }, { margin: 0.5, p: 0.55 }, { margin: 1.5, p: 0.5 }]), 0.55);
  const est = impliedWinProb([{ margin: -1.5, p: 0.62 }, { margin: 1.5, p: 0.5 }]);
  assert.ok(est > 0.5 && est < 0.62, `estimate ${est} should lie between the neighbours`);
  assert.equal(impliedWinProb([{ margin: 3.5, p: 0.4 }, { margin: 7.5, p: 0.2 }]), null);
});

test('medianMargin interpolates where the ladder crosses 50%', { todo: 'Sai' }, () => {
  close(medianMargin([{ margin: 1.5, p: 0.6 }, { margin: 3.5, p: 0.4 }]), 2.5);
  assert.equal(medianMargin([{ margin: 1.5, p: 0.3 }]), null);
});

test('steam finds a real jump and ignores small noise', { todo: 'Sai' }, () => {
  assert.deepEqual(steam([50, 51, 50, 51, 50], { windowHours: 2, minCents: 4 }), []);
  const moves = steam([null, 73, 73, 73, 83, 83], { windowHours: 1, minCents: 4 });
  assert.equal(moves.length, 1);
  assert.equal(moves[0].change, 10);
  assert.equal(moves[0].from, 73);
  assert.equal(moves[0].to, 83);
});
