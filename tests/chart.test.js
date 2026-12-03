// Candle-chart axis ticks and zoom/pan window (drafted by Claude, see prompt_log.md). Pure, no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialView, niceTicks, panView, quietMarket, zoomView } from '../src/lib/chart.js';

test('axis ticks land on round 1/2/2.5/5 steps inside the range', () => {
  assert.deepEqual(niceTicks(6, 104, 4), [25, 50, 75, 100]); // a whole-game moneyline range
  assert.deepEqual(niceTicks(21.3, 58.9, 4), [30, 40, 50]);
  assert.deepEqual(niceTicks(47.2, 52.6, 4), [48, 50, 52]);
  assert.deepEqual(niceTicks(47.2, 52.6, 6), [48, 49, 50, 51, 52]);
  assert.deepEqual(niceTicks(5, 5), [5]);
});

test('zoom keeps the point under the pointer still and never leaves the data', () => {
  assert.deepEqual(initialView(200, 90), [110, 200]); // long series open on the latest 90
  assert.deepEqual(initialView(40, 90), [0, 40]);
  assert.deepEqual(zoomView([0, 100], 100, 0.5, 0.5), [25, 75]); // zoom in around the middle
  assert.deepEqual(zoomView([0, 100], 100, 0.5, 1), [50, 100]); // anchored at the right edge
  assert.deepEqual(zoomView([50, 100], 100, 3, 1), [0, 100]); // zoom out is capped at all candles
  assert.deepEqual(zoomView([0, 12], 100, 0.1, 0.5), [1, 11]); // never fewer than 10 candles
});

test('pan slides the window and stops at either end', () => {
  assert.deepEqual(panView([20, 50], 100, -5), [15, 45]);
  assert.deepEqual(panView([20, 50], 100, -40), [0, 30]);
  assert.deepEqual(panView([20, 50], 100, 80), [70, 100]);
});

test('a flat long-shot line is flagged as quiet; a line that moved is not', () => {
  const k = (l, h, v) => ({ t: 0, o: l, h, l, c: h, v });
  assert.deepEqual(quietMarket([k(1, 1, 468), k(1, 1.5, 0)]), { lo: 1, hi: 1.5, volume: 468, longShot: true });
  assert.equal(quietMarket([k(40, 44, 10), k(30, 41, 5)]), null);
  assert.equal(quietMarket([k(48, 50, 3)]).longShot, false);
  assert.equal(quietMarket([]), null);
});
