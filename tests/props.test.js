// Tests for player-prop parsing (drafted by Claude, see prompt_log.md). No network.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { propCents, playerTeam, settledRange, parsePropEvent, loadProps } from '../api/_lib/props.js';
import { propLine } from '../src/lib/analysis.js';
import { GET as propsRoute } from '../api/props.js';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const mk = (ticker, sub, strike, { bid = '0.4000', ask = '0.4200', last = '0.4100', vol = '100.00', status = 'active', result = '' } = {}) => ({
  ticker, yes_sub_title: sub, floor_strike: strike, yes_bid_dollars: bid, yes_ask_dollars: ask, last_price_dollars: last, volume_fp: vol, status, result,
});

test('prop price: midpoint, else last trade, but an untraded "0.0000" is no price', () => {
  assert.equal(propCents(mk('T', 'x', 1, { bid: '0.4000', ask: '0.4200' })), 41);
  assert.equal(propCents(mk('T', 'x', 1, { bid: '0.0000', ask: '0.0600', last: '0.0300', vol: '12' })), 3);
  assert.equal(propCents(mk('T', 'x', 1, { bid: '0.0000', ask: '0.0600', last: '0.0000', vol: '0.00' })), null);
});

test('player team comes from the ticker prefix, longest code first', () => {
  assert.equal(playerTeam('LARMSTAFFORD9', ['KC', 'LAR']), 'LAR');
  assert.equal(playerTeam('KCPMAHOMES15', ['KC', 'LAR']), 'KC');
  assert.equal(playerTeam('NYJGWILSON17', ['NE', 'NYJ']), 'NYJ');
  assert.equal(playerTeam('XXSOMEONE1', ['KC', 'LAR']), null);
});

test('settled range brackets the real stat between the last paid rung and the first unpaid one', () => {
  const r = (at, result) => ({ at, result });
  assert.deepEqual(settledRange([r(150, 'yes'), r(175, 'yes'), r(200, 'no'), r(225, 'no')]), { lo: 175, hi: 200 });
  assert.deepEqual(settledRange([r(1, 'no'), r(2, 'no')]), { lo: null, hi: 1 });
  assert.deepEqual(settledRange([r(10, 'yes'), r(20, 'yes')]), { lo: 20, hi: null });
  assert.equal(settledRange([r(10, null)]), null);
});

test('an event groups into players with sorted rungs, most traded first', () => {
  const ev = 'KXNFLPASSYDS-26DEC03KCLAR';
  const players = parsePropEvent(
    {
      markets: [
        mk(`${ev}-KCPMAHOMES15-250`, 'Patrick Mahomes: 250+', 249.5, { vol: '50' }),
        mk(`${ev}-KCPMAHOMES15-200`, 'Patrick Mahomes: 200+', 199.5, { vol: '50' }),
        mk(`${ev}-LARMSTAFFORD9-225`, 'Matthew Stafford: 225+', 224.5, { vol: '500' }),
      ],
    },
    ['KC', 'LAR'],
  );
  assert.deepEqual(players.map((p) => [p.name, p.team, p.volume]), [['Matthew Stafford', 'LAR', 500], ['Patrick Mahomes', 'KC', 100]]);
  assert.deepEqual(players[1].rungs.map((r) => r.at), [200, 250]);
});

test('implied prop line is where the ladder crosses 50%, or which side it is on', () => {
  const rung = (strike, cents) => ({ strike, at: Math.ceil(strike), cents });
  const line = propLine([rung(199.5, 60), rung(224.5, 40)]);
  assert.equal(line.kind, 'line');
  assert.ok(Math.abs(line.value - 212) < 1e-9);
  assert.deepEqual(propLine([rung(44.5, 45), rung(49.5, 30)]), { kind: 'below', at: 45 });
  assert.deepEqual(propLine([rung(9.5, 90), rung(19.5, 70)]), { kind: 'above', at: 20 });
  assert.deepEqual(propLine([rung(9.5, null)]), { kind: 'none' });
});

test('loadProps leaves out categories Kalshi has no event for; bad tickers are a 400', async () => {
  const suffix = '26DEC03KCLAR';
  globalThis.fetch = async (url) => {
    const path = new URL(url).pathname.replace('/trade-api/v2', '');
    if (path === `/events/KXNFLGAME-${suffix}`) return Response.json({ event: { event_ticker: `KXNFLGAME-${suffix}`, markets: [{ ticker: `KXNFLGAME-${suffix}-KC` }, { ticker: `KXNFLGAME-${suffix}-LAR` }] } });
    if (path === `/events/KXNFLPASSYDS-${suffix}`) return Response.json({ event: { markets: [mk(`KXNFLPASSYDS-${suffix}-LARMSTAFFORD9-225`, 'Matthew Stafford: 225+', 224.5)] } });
    return new Response('{}', { status: 404 });
  };
  const props = await loadProps(`KXNFLGAME-${suffix}`);
  assert.equal(props.away, 'KC');
  assert.equal(props.home, 'LAR');
  assert.deepEqual(props.categories.map((c) => c.key), ['pass']);
  const res = await propsRoute(new Request('http://x/api/props?event=nope'));
  assert.equal(res.status, 400);
});

test('mid-game: rungs already paid out do not make the player look settled while others trade', () => {
  const ev = 'KXNFLPASSYDS-26DEC03KCLAR';
  const [p] = parsePropEvent(
    {
      markets: [
        mk(`${ev}-LARMSTAFFORD9-150`, 'Matthew Stafford: 150+', 149.5, { status: 'finalized', result: 'yes' }),
        mk(`${ev}-LARMSTAFFORD9-200`, 'Matthew Stafford: 200+', 199.5, { bid: '0.6000', ask: '0.6200' }),
        mk(`${ev}-LARMSTAFFORD9-250`, 'Matthew Stafford: 250+', 249.5, { bid: '0.3000', ask: '0.3200' }),
      ],
    },
    ['KC', 'LAR'],
  );
  assert.equal(p.outcome, null);
  assert.equal(p.rungs[0].result, 'yes');
  assert.equal(propLine(p.rungs).kind, 'line'); // the line comes from the rungs still trading
});
