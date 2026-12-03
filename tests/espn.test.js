// ESPN scoreboard parsing and the Kalshi<->ESPN join (drafted by Claude, see prompt_log.md).
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { espnDate, parseScoreboard, parseScoringPlays, kalshiCode } from '../api/_lib/espn.js';
import { idxAt, playSwings, scoreAt } from '../src/lib/analysis.js';
import { listGames } from '../api/_lib/kalshi.js';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const espnEvent = (date, away, home, as, hs, state = 'post') => ({
  date,
  status: { type: { state, completed: state === 'post' } },
  competitions: [{ competitors: [
    { homeAway: 'home', team: { abbreviation: home }, score: String(hs) },
    { homeAway: 'away', team: { abbreviation: away }, score: String(as) },
  ] }],
});

test('ticker dates map to ESPN dates, and ESPN team codes map to Kalshi codes', () => {
  assert.equal(espnDate('26NOV29BALHOU'), '20261129');
  assert.equal(espnDate('26DEC03KCLAR'), '20261203');
  assert.equal(espnDate('garbage'), null);
  assert.equal(kalshiCode('WSH'), 'WAS');
  assert.equal(kalshiCode('JAX'), 'JAC');
  assert.equal(kalshiCode('HOU'), 'HOU');
});

test('parseScoreboard keys games by Kalshi-style AWAYHOME with real kickoff and scores', () => {
  const games = parseScoreboard({ events: [espnEvent('2026-11-29T18:00Z', 'BAL', 'HOU', 23, 26), espnEvent('2026-11-29T21:25Z', 'WSH', 'ARI', 27, 17)] });
  const bal = games.get('BALHOU');
  assert.equal(bal.kickoff, Date.parse('2026-11-29T18:00:00Z') / 1000);
  assert.deepEqual([bal.away.score, bal.home.score, bal.completed], [23, 26, true]);
  assert.ok(games.has('WASARI'), 'WSH must be stored under Kalshi code WAS');
});

test('past games: settled Kalshi events joined to ESPN scores, newest first; ESPN down = no scores', async () => {
  const ml = (ev, team, result) => ({ ticker: `${ev}-${team}`, yes_sub_title: team, result, occurrence_datetime: '2026-11-29T21:00:00Z', status: 'finalized' });
  const kalshi = {
    events: [
      { event_ticker: 'KXNFLGAME-26NOV26KCBUF', title: 'Kansas City vs Buffalo', markets: [ml('KXNFLGAME-26NOV26KCBUF', 'KC', 'no'), ml('KXNFLGAME-26NOV26KCBUF', 'BUF', 'yes')] },
      { event_ticker: 'KXNFLGAME-26NOV29BALHOU', title: 'Baltimore vs Houston', markets: [ml('KXNFLGAME-26NOV29BALHOU', 'BAL', 'no'), ml('KXNFLGAME-26NOV29BALHOU', 'HOU', 'yes')] },
      { event_ticker: 'KXNFLGAME-26NOV22XXXYYY', title: 'no markets', markets: [] },
    ],
  };
  let askedStatus;
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    if (u.hostname.includes('espn')) {
      const d = u.searchParams.get('dates');
      const events = d === '20261129' ? [espnEvent('2026-11-29T18:00Z', 'BAL', 'HOU', 23, 26)] : [espnEvent('2026-11-27T01:20Z', 'KC', 'BUF', 10, 13)];
      return Response.json({ events });
    }
    askedStatus = u.searchParams.get('status');
    return Response.json(kalshi);
  };
  const games = await listGames({ past: true, now: Date.parse('2026-11-30T12:00:00Z') / 1000 });
  assert.equal(askedStatus, 'settled');
  assert.deepEqual(games.map((g) => g.event), ['KXNFLGAME-26NOV29BALHOU', 'KXNFLGAME-26NOV26KCBUF']);
  assert.deepEqual(games[0].score, { away: 23, home: 26, completed: true });
  assert.equal(games[0].home.won, true);
  assert.equal(games[0].kickoffSource, 'espn');
});

test('ESPN outage: games still load, with estimated kickoff and no scores', async () => {
  const ev = 'KXNFLGAME-26NOV16DALLV'; // a date no other test has cached
  globalThis.fetch = async (url) => {
    if (new URL(url).hostname.includes('espn')) return new Response('down', { status: 503 });
    return Response.json({ events: [{ event_ticker: ev, title: 'Dallas vs Las Vegas', markets: [
      { ticker: `${ev}-DAL`, yes_sub_title: 'Dallas', result: 'yes', occurrence_datetime: '2026-11-17T04:15:00Z' },
      { ticker: `${ev}-LV`, yes_sub_title: 'Las Vegas', result: 'no', occurrence_datetime: '2026-11-17T04:15:00Z' },
    ] }] });
  };
  const [g] = await listGames({ past: true });
  assert.equal(g.kickoffSource, 'estimate');
  assert.equal(g.score, null);
  assert.equal(g.kickoff, '2026-11-17T01:15:00.000Z'); // Kalshi end time − 3h
});

test('scoring plays get their real time by joining scoringPlays to drive plays on id', () => {
  const summary = {
    scoringPlays: [
      { id: '9', type: { abbreviation: 'TD' }, team: { abbreviation: 'HOU' }, awayScore: 23, homeScore: 23, period: { number: 4 }, clock: { displayValue: '3:00' }, text: 'TD' },
      { id: '2', type: { abbreviation: 'FG' }, team: { abbreviation: 'WSH' }, awayScore: 3, homeScore: 0, period: { number: 1 }, clock: { displayValue: '11:30' }, text: 'FG' },
      { id: '5', type: { abbreviation: 'FG' }, team: { abbreviation: 'HOU' }, awayScore: 3, homeScore: 3, period: { number: 2 }, clock: { displayValue: '1:00' }, text: 'no wallclock' },
    ],
    drives: { previous: [{ plays: [{ id: '2', wallclock: '2026-11-29T18:08:15Z' }, { id: '5' }] }], current: { plays: [{ id: '9', wallclock: '2026-11-29T20:46:40Z' }] } },
  };
  const plays = parseScoringPlays(summary);
  assert.equal(plays.length, 2); // the play with no wallclock can't be placed on a timeline
  assert.deepEqual(plays.map((p) => [p.team, p.kind, p.away, p.home]), [['WAS', 'FG', 3, 0], ['HOU', 'TD', 23, 23]]); // oldest first, Kalshi codes
  assert.equal(plays[0].t, Date.parse('2026-11-29T18:08:15Z') / 1000);
  assert.deepEqual(parseScoringPlays(null), []);
});

test('score at a moment and the market reaction to each score', () => {
  const plays = [{ t: 130, away: 0, home: 3 }, { t: 400, away: 7, home: 3 }];
  assert.equal(scoreAt(plays, 100), null);
  assert.equal(scoreAt(plays, 130).home, 3);
  assert.equal(scoreAt(plays, 999).away, 7);
  const timeline = [60, 120, 180, 240, 300, 360, 420, 480, 540];
  const series = [50, 52, 58, 60, 61, 61, 45, 40, 41];
  const [fg, td] = playSwings(plays, timeline, series);
  assert.equal(idxAt(timeline, 130), 2); // the 1-minute candle ending at 180 contains t=130
  assert.deepEqual([fg.before, fg.after, fg.change], [50, 61, 11]); // 2 min before vs 3 min after
  assert.deepEqual([td.i, td.before, td.change], [6, 61, 41 - 61]);
});
