// Backend behaviour against a fake Kalshi: global fetch is replaced, so no network is used.
// Drafted by Claude (see prompt_log.md).
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { getJson, listGames, loadGame, trimToLastCandle } from '../api/_lib/kalshi.js';
import { GET as gamesRoute } from '../api/games.js';
import { GET as gameRoute } from '../api/game.js';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Install a fake fetch: routes maps a pathname to a JSON body, or to a number for an HTTP error. */
function fakeKalshi(routes) {
  globalThis.fetch = async (url) => {
    const { pathname } = new URL(url);
    const key = pathname.replace('/trade-api/v2', '');
    const hit = routes[key];
    if (hit === undefined || typeof hit === 'number') return new Response('{}', { status: hit ?? 404 });
    return Response.json(typeof hit === 'function' ? hit(new URL(url)) : hit);
  };
}

/** Fake 1-minute candles: trades at kickoff+2min (60¢) and kickoff+7min (40¢) for every ticker asked. */
function minuteCandles(url, kickoff) {
  const minute = (ts, cents) => ({ end_period_ts: ts, yes_bid: { close_dollars: (cents / 100).toFixed(2) }, yes_ask: { close_dollars: (cents / 100).toFixed(2) } });
  return {
    markets: url.searchParams.get('market_tickers').split(',').map((t) => ({ market_ticker: t, candlesticks: [minute(kickoff + 120, 60), minute(kickoff + 420, 40)] })),
  };
}

const mlMarket = (event, team, name, occ = '2026-11-29T21:00:00Z', status = 'active') => ({
  ticker: `${event}-${team}`,
  yes_sub_title: name,
  yes_bid_dollars: '0.5000',
  yes_ask_dollars: '0.5200',
  occurrence_datetime: occ,
  open_time: '2026-11-28T00:00:00Z',
  status,
});

test('listGames skips a malformed event, orders away/home, sorts by kickoff', async () => {
  fakeKalshi({
    '/events': {
      events: [
        { event_ticker: 'KXNFLGAME-26DEC06BUFNE', title: 'Buffalo vs New England', markets: [mlMarket('KXNFLGAME-26DEC06BUFNE', 'NE', 'New England', '2026-12-06T21:00:00Z'), mlMarket('KXNFLGAME-26DEC06BUFNE', 'BUF', 'Buffalo', '2026-12-06T21:00:00Z')] },
        { event_ticker: 'KXNFLGAME-WEIRD', title: 'Bad', markets: [] },
        { event_ticker: 'KXNFLGAME-26NOV29BALHOU', title: 'Baltimore vs Houston', markets: [mlMarket('KXNFLGAME-26NOV29BALHOU', 'BAL', 'Baltimore'), mlMarket('KXNFLGAME-26NOV29BALHOU', 'HOU', 'Houston')] },
      ],
    },
  });
  const games = await listGames();
  assert.deepEqual(games.map((g) => g.event), ['KXNFLGAME-26NOV29BALHOU', 'KXNFLGAME-26DEC06BUFNE']);
  assert.equal(games[1].away.code, 'BUF'); // NE was listed first, but the ticker says BUF is away
  assert.equal(games[1].home.code, 'NE');
  assert.equal(games[0].kickoff, '2026-11-29T18:00:00.000Z'); // expected end − 3h
});

test('loadGame works when Kalshi has no spread or total markets for the game', async () => {
  const ev = 'KXNFLGAME-26NOV29BALHOU';
  const now = Date.parse('2026-11-29T15:30:00Z') / 1000;
  fakeKalshi({
    [`/events/${ev}`]: { event: { event_ticker: ev, title: 'Baltimore vs Houston', markets: [mlMarket(ev, 'BAL', 'Baltimore'), mlMarket(ev, 'HOU', 'Houston')] } },
    // spread + total events are absent -> 404
    '/markets/candlesticks': (url) => ({
      markets: url.searchParams.get('market_tickers').split(',').map((t) => ({
        market_ticker: t,
        candlesticks: [{ end_period_ts: Date.parse('2026-11-29T15:00:00Z') / 1000, yes_bid: { close_dollars: '0.40' }, yes_ask: { close_dollars: '0.42' } }],
      })),
    }),
  });
  const game = await loadGame(ev, { now, days: 1 });
  assert.equal(game.away, 'BAL');
  assert.equal(game.home, 'HOU');
  assert.equal(game.final, false);
  assert.deepEqual([...new Set(game.markets.map((m) => m.type))], ['moneyline']);
  const hou = game.markets.find((m) => m.team === 'HOU');
  assert.equal(hou.series.length, game.timeline.length);
  assert.equal(hou.series.at(-1), 41); // 15:00 candle carried into the live 16:00 hour
});

test('API routes turn failures into JSON errors with the right status', async () => {
  fakeKalshi({ '/events': 500 });
  let res = await gamesRoute();
  assert.equal(res.status, 502);
  assert.match((await res.json()).error, /Kalshi returned HTTP 500/);

  res = await gameRoute(new Request('http://x/api/game?event=not-a-ticker'));
  assert.equal(res.status, 400);

  fakeKalshi({}); // every Kalshi path 404s
  res = await gameRoute(new Request('http://x/api/game?event=KXNFLGAME-26NOV29BALHOU'));
  assert.equal(res.status, 404);
  assert.match((await res.json()).error, /No moneyline event/);
});

test('a finished game ends at its last candle instead of running flat to now', () => {
  const timeline = [3600, 7200, 10800, 14400];
  const candles = new Map([['A', [{ end_period_ts: 3600 }, { end_period_ts: 7200 }]], ['B', []]]);
  assert.deepEqual(trimToLastCandle(timeline, candles), [3600, 7200]);
  assert.deepEqual(trimToLastCandle(timeline, new Map()), [3600]); // never empty
});

test('game-day detail: 1-minute steps; an estimated kickoff keeps the 2h lead', async () => {
  const ev = 'KXNFLGAME-26NOV29BALHOU';
  const kickoff = Date.parse('2026-11-29T18:00:00Z') / 1000; // Kalshi end time 21:00Z − 3h (ESPN is down here)
  let asked;
  fakeKalshi({
    [`/events/${ev}`]: { event: { event_ticker: ev, title: 'Baltimore vs Houston', markets: [mlMarket(ev, 'BAL', 'Baltimore'), mlMarket(ev, 'HOU', 'Houston')] } },
    '/markets/candlesticks': (url) => {
      asked = url.searchParams;
      return minuteCandles(url, kickoff);
    },
  });
  const now = kickoff + 600; // 18:10, game in progress
  const game = await loadGame(ev, { now, detail: 'game' });
  assert.equal(asked.get('period_interval'), '1');
  assert.equal(game.step, 60);
  assert.equal(game.timeline[0], kickoff - 2 * 3600); // estimated kickoff: window still opens 2h before
  assert.equal(game.timeline.at(-1), kickoff + 600);
  assert.deepEqual(game.plays, []); // no ESPN, no scoring plays, no crash
  const hou = game.markets.find((m) => m.team === 'HOU').series;
  const at = (ts) => hou[game.timeline.indexOf(ts)];
  // 18:01 -> no trade yet; 18:02..18:06 -> the 18:02 candle carried forward; 18:07 on -> 40
  assert.deepEqual([at(kickoff + 60), at(kickoff + 120), at(kickoff + 360), at(kickoff + 420), at(kickoff + 600)], [null, 60, 60, 40, 40]);

  await assert.rejects(loadGame(ev, { now: kickoff - 3 * 3600, detail: 'game' }), /starts 2 hours before kickoff/);
});

test('game-day detail for a started game with ESPN: just the live game, plus scoring plays', async () => {
  const ev = 'KXNFLGAME-26NOV29BALHOU';
  const kickoff = Date.parse('2026-11-29T18:00:00Z') / 1000;
  fakeKalshi({
    [`/events/${ev}`]: { event: { event_ticker: ev, title: 'Baltimore vs Houston', markets: [mlMarket(ev, 'BAL', 'Baltimore'), mlMarket(ev, 'HOU', 'Houston')] } },
    '/markets/candlesticks': (url) => minuteCandles(url, kickoff),
    '/apis/site/v2/sports/football/nfl/scoreboard': {
      events: [{ id: '401', date: '2026-11-29T18:00Z', status: { type: { state: 'in', completed: false } }, competitions: [{ competitors: [
        { homeAway: 'home', team: { abbreviation: 'HOU' }, score: '3' },
        { homeAway: 'away', team: { abbreviation: 'BAL' }, score: '0' },
      ] }] }],
    },
    '/apis/site/v2/sports/football/nfl/summary': (url) => {
      assert.equal(url.searchParams.get('event'), '401');
      return {
        scoringPlays: [{ id: 'p1', type: { abbreviation: 'FG' }, team: { abbreviation: 'HOU' }, awayScore: 0, homeScore: 3, period: { number: 1 }, clock: { displayValue: '11:30' }, text: 'FG' }],
        drives: { previous: [{ plays: [{ id: 'p1', wallclock: '2026-11-29T18:06:30Z' }] }] },
      };
    },
  });
  const game = await loadGame(ev, { now: kickoff + 600, detail: 'game' });
  assert.equal(game.timeline[0], kickoff - 600); // real kickoff: opens 10 min before, no flat pre-game hours
  assert.equal(game.plays.length, 1);
  assert.deepEqual([game.plays[0].team, game.plays[0].kind, game.plays[0].t], ['HOU', 'FG', kickoff + 390]);
});

test('a Kalshi 429 is retried, and a persistent one becomes a clear 503', async () => {
  let calls = 0;
  globalThis.fetch = async () => (++calls < 2 ? new Response('{}', { status: 429 }) : Response.json({ ok: 1 }));
  assert.deepEqual(await getJson('/x'), { ok: 1 }); // one retry, then success
  assert.equal(calls, 2);
  globalThis.fetch = async () => new Response('{}', { status: 429 });
  await assert.rejects(getJson('/x'), (err) => err.status === 503 && /rate-limiting/.test(err.message));
});
