// Tests for the Kalshi parsing/alignment helpers (drafted by Claude, see prompt_log.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dollarsToCents, candleCents, alignToTimeline, hourlyTimeline, gameSuffix, teamFromTicker } from '../api/_lib/kalshi.js';

test('dollar strings become integer cents without float drift', () => {
  assert.equal(dollarsToCents('0.4600'), 46);
  assert.equal(dollarsToCents('0.2900'), 29); // 0.29*100 = 28.999999999999996 in JS
  assert.equal(dollarsToCents(''), null);
  assert.equal(dollarsToCents(undefined), null);
});

test('candle price is the midpoint of a two-sided quote, else last trade', () => {
  assert.equal(candleCents({ yes_bid: { close_dollars: '0.7300' }, yes_ask: { close_dollars: '0.7400' } }), 73.5);
  // one-sided book (bid 0) -> fall back to last traded price
  assert.equal(candleCents({ yes_bid: { close_dollars: '0.0000' }, yes_ask: { close_dollars: '0.2000' }, price: { close_dollars: '0.0500' } }), 5);
  assert.equal(candleCents({ yes_bid: {}, yes_ask: {}, price: {} }), null);
});

test('sparse candles are carried forward on the shared timeline, null before the first', () => {
  const timeline = [3600, 7200, 10800, 14400];
  const q = (b, a, ts) => ({ end_period_ts: ts, yes_bid: { close_dollars: b }, yes_ask: { close_dollars: a } });
  const candles = [q('0.40', '0.42', 7200), q('0.50', '0.52', 14400)];
  assert.deepEqual(alignToTimeline(timeline, candles), [null, 41, 41, 51]);
});

test('timeline includes the live hour (Kalshi labels candles by END of hour)', () => {
  const t = hourlyTimeline(3600 * 10 + 5, 3600 * 12 + 1800); // 10:00:05 .. 12:30
  assert.deepEqual(t, [3600 * 11, 3600 * 12, 3600 * 13]);
});

test('event tickers validate, and team codes come from market tickers', () => {
  assert.equal(gameSuffix('KXNFLSPREAD-26NOV29BALHOU'), '26NOV29BALHOU');
  assert.throws(() => gameSuffix('KXNBAGAME-26NOV29BOSNYK'), /Not an NFL game/);
  assert.equal(teamFromTicker('KXNFLSPREAD-26NOV29BALHOU-HOU28'), 'HOU');
  assert.equal(teamFromTicker('KXNFLGAME-26NOV29KCLV-LV'), 'LV');
});

test("kickoff is estimated as Kalshi's expected game end minus 3 hours", async () => {
  const { estimatedKickoff } = await import('../api/_lib/kalshi.js');
  // BAL@HOU 2026-11-29: Kalshi occurrence 21:00Z, ESPN kickoff 18:00Z
  assert.equal(estimatedKickoff({ occurrence_datetime: '2026-11-29T21:00:00Z' }), Date.parse('2026-11-29T18:00:00Z') / 1000);
  assert.equal(estimatedKickoff({}), null);
});
