// Tests for single-market OHLC candles (drafted by Claude, see prompt_log.md). No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toOhlc, mergeCandles, candleWindow, RESOLUTIONS } from '../api/_lib/candles.js';
import { GET as candlesRoute } from '../api/candles.js';

test('traded periods use trade OHLC; quiet periods are flat at the bid/ask midpoint', () => {
  const traded = { end_period_ts: 60, volume_fp: '10.00', price: { open_dollars: '0.5000', high_dollars: '0.5400', low_dollars: '0.4900', close_dollars: '0.5300' } };
  assert.deepEqual(toOhlc(traded), { t: 60, o: 50, h: 54, l: 49, c: 53, v: 10 });
  const quiet = { end_period_ts: 120, volume_fp: '0.00', price: {}, yes_bid: { close_dollars: '0.4000' }, yes_ask: { close_dollars: '0.4200' } };
  assert.deepEqual(toOhlc(quiet), { t: 120, o: 41, h: 41, l: 41, c: 41, v: 0 });
  assert.equal(toOhlc({ end_period_ts: 1, price: {}, yes_bid: { close_dollars: '0.0000' }, yes_ask: { close_dollars: '1.0000' } }), null);
});

test('1-minute candles merge into 5-minute buckets labelled by bucket end', () => {
  const k = (t, o, h, l, c, v) => ({ t, o, h, l, c, v });
  const merged = mergeCandles([k(60, 50, 51, 49, 50, 1), k(120, 50, 55, 50, 54, 2), k(300, 54, 54, 52, 53, 3), k(360, 53, 53, 53, 53, 0)], 300);
  assert.deepEqual(merged, [k(300, 50, 55, 49, 53, 6), k(600, 53, 53, 53, 53, 0)]);
});

test('bad tickers and resolutions are 400s, not Kalshi calls', async () => {
  assert.equal((await candlesRoute(new Request('http://x/api/candles?ticker=../etc'))).status, 400);
  assert.equal((await candlesRoute(new Request('http://x/api/candles?ticker=KXNFLGAME-26DEC03KCLAR-KC&res=2d'))).status, 400);
});

test('a start time pins 1m/5m candles to the game; 1h always shows the last week', () => {
  const now = 1_000_000;
  assert.deepEqual(candleWindow(RESOLUTIONS['5m'], { start: now - 4 * 3600, end: now - 600, now }), [now - 4 * 3600, now - 600]);
  assert.deepEqual(candleWindow(RESOLUTIONS['1m'], { start: now - 9 * 3600, now }), [now - 6 * 3600, now]); // capped at 6h
  assert.deepEqual(candleWindow(RESOLUTIONS['1m'], { now }), [now - 3 * 3600, now]); // no start: last 3h
  assert.deepEqual(candleWindow(RESOLUTIONS['1h'], { start: now - 3600, end: now + 99, now }), [now - 7 * 86400, now]); // never past now
});
