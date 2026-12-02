// Tests for price formatting and team logos (drafted by Claude, see prompt_log.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { americanOdds, fmtOdds } from '../src/lib/format.js';
import { logoUrl } from '../src/lib/teams.js';

test('cents convert to American odds on both sides of even money', () => {
  assert.equal(americanOdds(60), -150);
  assert.equal(americanOdds(40), 150);
  assert.equal(americanOdds(50), -100);
  assert.equal(americanOdds(80), -400);
  assert.equal(americanOdds(25), 300);
  assert.equal(americanOdds(73.5), -277); // candle midpoints can be half cents
});

test('odds are undefined at 0¢, 100¢ and for missing prices', () => {
  for (const c of [0, 100, null, undefined, NaN, -5]) assert.equal(americanOdds(c), null);
  assert.equal(fmtOdds(null), '–');
  assert.equal(fmtOdds(40), '+150');
  assert.equal(fmtOdds(60), '−150');
});

test('logo URLs use ESPN codes, and junk codes get no URL', () => {
  assert.match(logoUrl('KC'), /nfl\/500\/kc\.png/);
  assert.match(logoUrl('WAS'), /nfl\/500\/wsh\.png/);
  assert.match(logoUrl('JAC'), /nfl\/500\/jax\.png/);
  assert.equal(logoUrl(''), null);
  assert.equal(logoUrl('../x'), null);
  assert.equal(logoUrl(null), null);
});
