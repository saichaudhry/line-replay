// Kalshi public API helpers. GET only, no key, no account access.
// Drafted by Claude (Opus 5.5) — see prompt_log.md.

import { espnDate, espnFields, espnGame, scoreboard, scoringPlays } from './espn.js';

export const BASE = 'https://api.elections.kalshi.com/trade-api/v2';
const SERIES = { moneyline: 'KXNFLGAME', spread: 'KXNFLSPREAD', total: 'KXNFLTOTAL' };
const TICKERS_PER_CANDLE_CALL = 20; // 27 worked, 46 failed when tested on 2026-11-29
const FINE_STEP = 60; // game-day detail: every 1-minute candle (in-game prices move fast)
const FINE_BEFORE = 2 * 3600; // before kickoff, the game-day window opens 2h early
const LIVE_LEAD = 10 * 60; // once a game has started (real ESPN kickoff), it opens 10 min before: just the live game
const FINE_AFTER = 5 * 3600; // ...and ends at most 5h after it
const HOUR = 3600;

export class KalshiError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

/** "0.4600" -> 46. Returns null for missing/blank/non-numeric values. */
export function dollarsToCents(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

/**
 * Price for one candle, in cents. Uses the bid/ask midpoint when the quote is two-sided
 * and sane; otherwise the last traded close; otherwise null (caller carries forward).
 */
export function candleCents(candle) {
  const bid = dollarsToCents(candle?.yes_bid?.close_dollars);
  const ask = dollarsToCents(candle?.yes_ask?.close_dollars);
  if (bid !== null && ask !== null && bid > 0 && ask < 100 && ask >= bid) {
    return (bid + ask) / 2;
  }
  return dollarsToCents(candle?.price?.close_dollars);
}

/**
 * Put sparse per-market candles on one shared timeline.
 * Candles only exist for periods with activity, so each timeline point takes the latest candle
 * ending at or before it (carry-forward). Points before a market's first candle are null.
 * Works for any step: hourly candles on an hourly grid, or 1-minute candles on a 5-minute grid.
 * @param {number[]} timeline  period-end unix timestamps, ascending
 * @param {object[]} candles   Kalshi candles, any order
 * @returns {(number|null)[]}  one price (cents) per timeline entry
 */
export function alignToTimeline(timeline, candles) {
  const priced = (candles || [])
    .map((c) => ({ ts: c.end_period_ts, cents: candleCents(c) }))
    .filter((c) => c.cents !== null)
    .sort((a, b) => a.ts - b.ts);
  const out = [];
  let last = null;
  let j = 0;
  for (const ts of timeline) {
    while (j < priced.length && priced[j].ts <= ts) last = priced[j++].cents;
    out.push(last);
  }
  return out;
}

/**
 * Hourly end-of-period timestamps covering [startTs, endTs]. Both ends round UP to the hour,
 * because Kalshi labels a candle by the END of its hour: the live, still-open hour's candle
 * has a timestamp later than "now" and would be dropped if we rounded endTs down.
 */
export function hourlyTimeline(startTs, endTs) {
  return stepTimeline(startTs, endTs, HOUR);
}

/** Same as hourlyTimeline for any step in seconds. */
export function stepTimeline(startTs, endTs, step) {
  const first = Math.ceil(startTs / step) * step;
  const last = Math.ceil(endTs / step) * step;
  const out = [];
  for (let t = first; t <= last; t += step) out.push(t);
  return out;
}

/**
 * Estimated kickoff (unix seconds) from a market's occurrence/expected-expiration time.
 * Kalshi's `occurrence_datetime` for NFL games is the EXPECTED END of the game, not the start:
 * checked against ESPN on 2026-11-29 (BAL@HOU ESPN 18:00Z vs Kalshi 21:00Z; SEA@SF 21:25Z vs
 * 00:25Z; CAR@TB 01:15Z vs 04:15Z). So kickoff ~= that time minus 3 hours.
 */
export const GAME_LENGTH_SECONDS = 3 * HOUR;
export function estimatedKickoff(market) {
  const iso = market?.occurrence_datetime || market?.expected_expiration_time;
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? Math.floor(t / 1000) - GAME_LENGTH_SECONDS : null;
}

/** Drop timeline hours after the latest candle of any market (keeps at least one hour). */
export function trimToLastCandle(timeline, candlesByTicker) {
  let lastTs = -Infinity;
  for (const list of candlesByTicker.values()) for (const c of list) lastTs = Math.max(lastTs, c.end_period_ts);
  const trimmed = timeline.filter((t) => t <= lastTs);
  return trimmed.length ? trimmed : timeline.slice(0, 1);
}

/** "KXNFLGAME-26NOV29BALHOU" -> "26NOV29BALHOU". Throws on anything else. */
export function gameSuffix(eventTicker) {
  const m = /^KXNFL(?:GAME|SPREAD|TOTAL)-(\d{2}[A-Z]{3}\d{2}[A-Z]{4,6})$/.exec(String(eventTicker || '').toUpperCase());
  if (!m) throw new KalshiError(`Not an NFL game ticker: ${eventTicker}`, 400);
  return m[1];
}

/** "KXNFLSPREAD-26NOV29BALHOU-HOU28" -> "HOU" (team code = suffix minus trailing digits). */
export function teamFromTicker(marketTicker) {
  const last = String(marketTicker).split('-').pop();
  return last.replace(/\d+$/, '');
}

const RETRY_429_MS = [400, 1200]; // Kalshi rate-limits bursts (seen 2026-12-03); back off twice, then give up

export async function getJson(path, params = {}, { timeoutMs = 8000, allow404 = false } = {}) {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  let res;
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json' } });
    } catch (err) {
      throw new KalshiError(`Kalshi did not respond (${err.name === 'TimeoutError' ? 'timeout' : err.message})`);
    }
    if (res.status !== 429 || attempt >= RETRY_429_MS.length) break;
    await new Promise((r) => setTimeout(r, RETRY_429_MS[attempt]));
  }
  if (res.status === 429) throw new KalshiError('Kalshi is rate-limiting requests right now. Wait a few seconds and try again.', 503);
  if (allow404 && res.status === 404) return null;
  if (!res.ok) throw new KalshiError(`Kalshi returned HTTP ${res.status} for ${path}`, res.status === 404 ? 404 : 502);
  return res.json();
}

function summarizeMarket(m, type) {
  return {
    ticker: m.ticker,
    type,
    team: type === 'total' ? null : teamFromTicker(m.ticker),
    strike: m.floor_strike ?? null,
    label: m.yes_sub_title || m.title,
    status: m.status,
    result: m.result || null,
    bid: dollarsToCents(m.yes_bid_dollars),
    ask: dollarsToCents(m.yes_ask_dollars),
    last: dollarsToCents(m.last_price_dollars),
    openTime: m.open_time,
  };
}

// Past tab: settled games whose markets closed in the last 25 days. Kalshi closes a game market ~2
// days after kickoff, so this covers the 3 NFL weeks the picker shows (this week + 2 before).
const PAST_DAYS = 25;

/**
 * NFL games for the picker. Upcoming/live (status=open) soonest first, or with `past: true`
 * finished games (status=settled, last PAST_DAYS days) most recent first. Kickoff and scores
 * come from ESPN when it has the game; otherwise kickoff is Kalshi's end time − 3h.
 */
export async function listGames({ past = false, now = Math.floor(Date.now() / 1000) } = {}) {
  const params = { series_ticker: SERIES.moneyline, with_nested_markets: true, limit: past ? 200 : 100 };
  if (past) Object.assign(params, { status: 'settled', min_close_ts: now - PAST_DAYS * 86400 });
  else params.status = 'open';
  const data = await getJson('/events', params);

  const parsed = (data.events || []).flatMap((e) => {
    const markets = e.markets || [];
    if (!markets.length) return []; // Kalshi returns some settled events with no markets attached
    let suffix;
    try {
      suffix = gameSuffix(e.event_ticker);
    } catch {
      return []; // one oddly-named event shouldn't take down the whole list
    }
    const teams = markets.map((m) => ({
      code: teamFromTicker(m.ticker),
      name: m.yes_sub_title,
      bid: dollarsToCents(m.yes_bid_dollars),
      ask: dollarsToCents(m.yes_ask_dollars),
      won: m.result === 'yes' ? true : m.result === 'no' ? false : null,
    }));
    // Ticker suffix is away code then home code (e.g. 26NOV29BALHOU = BAL at HOU).
    const codes = suffix.slice(7);
    teams.sort((a, b) => codes.indexOf(a.code) - codes.indexOf(b.code));
    return [{ e, suffix, teams, estimate: estimatedKickoff(markets[0]) }];
  });

  // One ESPN request per game date, in parallel; failures just mean no scores.
  const dates = [...new Set(parsed.map((g) => espnDate(g.suffix)))];
  const boards = new Map(await Promise.all(dates.map(async (d) => [d, await scoreboard(d)])));

  const games = parsed.map(({ e, suffix, teams, estimate }) => {
    const espn = boards.get(espnDate(suffix))?.get(suffix.slice(7)) || null;
    const kickoff = espn?.kickoff ?? estimate;
    return {
      event: e.event_ticker,
      title: e.title,
      kickoff: kickoff === null ? null : new Date(kickoff * 1000).toISOString(),
      final: past,
      ...espnFields(espn),
      away: teams[0] || null,
      home: teams[1] || null,
    };
  });
  // Newest first for past games, soonest first otherwise; games with no kickoff always go last (REVIEW.md F6).
  games.sort((a, b) => {
    if (!a.kickoff || !b.kickoff) return (a.kickoff ? 0 : 1) - (b.kickoff ? 0 : 1);
    return a.kickoff.localeCompare(b.kickoff) * (past ? -1 : 1);
  });
  return games;
}

async function candlesFor(tickers, startTs, endTs, periodMinutes = 60) {
  const chunks = [];
  for (let i = 0; i < tickers.length; i += TICKERS_PER_CANDLE_CALL) chunks.push(tickers.slice(i, i + TICKERS_PER_CANDLE_CALL));
  const results = await Promise.all(
    chunks.map((chunk) =>
      getJson('/markets/candlesticks', {
        market_tickers: chunk.join(','),
        start_ts: startTs,
        end_ts: endTs,
        period_interval: periodMinutes,
      }, { timeoutMs: 12000 }),
    ),
  );
  const byTicker = new Map();
  for (const r of results) for (const m of r.markets || []) byTicker.set(m.market_ticker, m.candlesticks || []);
  return byTicker;
}

/**
 * Everything the game page needs: the three market families and their aligned price history.
 * Default: hourly, up to `days` back. With `detail: 'game'`: 1-minute steps covering the game:
 * from 10 min before kickoff once it has started (2h before while it hasn't) to at most 5h after,
 * plus ESPN's scoring plays with their real times.
 * @param {string} eventTicker any of KXNFLGAME/SPREAD/TOTAL-<suffix>
 * @param {{days?: number, now?: number, detail?: 'week'|'game'}} opts
 */
export async function loadGame(eventTicker, { days = 7, now = Math.floor(Date.now() / 1000), detail = 'week' } = {}) {
  const suffix = gameSuffix(eventTicker);
  const [ml, spread, total, espn] = await Promise.all([
    ...Object.values(SERIES).map((series) => getJson(`/events/${series}-${suffix}`, { with_nested_markets: true }, { allow404: true })),
    espnGame(suffix),
  ]);
  if (!ml) throw new KalshiError(`No moneyline event for ${suffix}`, 404);

  const markets = [
    ...(ml.event.markets || []).map((m) => summarizeMarket(m, 'moneyline')),
    ...(spread?.event.markets || []).map((m) => summarizeMarket(m, 'spread')),
    ...(total?.event.markets || []).map((m) => summarizeMarket(m, 'total')),
  ];

  // ESPN's real kickoff when available; Kalshi's end-time estimate otherwise.
  const kickoff = espn?.kickoff ?? estimatedKickoff(ml.event.markets?.[0]);
  let startTs;
  let fullTimeline;
  let period = 60;
  if (detail === 'game') {
    if (!kickoff) throw new KalshiError('No kickoff time for this game, so game-day detail is unavailable', 404);
    if (now < kickoff - FINE_BEFORE) throw new KalshiError('Game-day detail starts 2 hours before kickoff', 400);
    // Started games skip the flat pre-game hours so the chart is the game itself. An estimated
    // kickoff can be off, so those keep the 2h lead rather than risk cutting off the start.
    startTs = espn && now >= kickoff ? kickoff - LIVE_LEAD : kickoff - FINE_BEFORE;
    fullTimeline = stepTimeline(startTs, Math.min(now, kickoff + FINE_AFTER), FINE_STEP);
    period = 1;
  } else {
    const opened = Math.min(...markets.map((m) => Date.parse(m.openTime) / 1000).filter(Number.isFinite));
    startTs = Math.max(Number.isFinite(opened) ? opened : now - days * 86400, now - days * 86400);
    fullTimeline = hourlyTimeline(startTs, now);
  }
  const [candles, plays] = await Promise.all([
    candlesFor(markets.map((m) => m.ticker), startTs, fullTimeline.at(-1) ?? now, period),
    // Scoring plays (ESPN, optional) are only drawn on the game-day chart.
    detail === 'game' && espn && espn.state !== 'pre' ? scoringPlays(espn.id) : [],
  ]);

  // A finished game stops producing candles; without trimming, the replay would run on past the
  // final whistle as a flat line still labelled "live". End it at the last candle instead.
  // REVIEW.md F3: "not active" also matches paused or not-yet-open markets. Prefer ESPN's
  // completed flag; without ESPN, only Kalshi's post-game statuses count as final.
  const POST_GAME = ['determined', 'finalized', 'settled'];
  const final = espn ? espn.completed : markets.some((m) => m.type === 'moneyline' && POST_GAME.includes(m.status));
  const timeline = final ? trimToLastCandle(fullTimeline, candles) : fullTimeline;

  const codes = suffix.slice(7);
  const mlTeams = markets.filter((m) => m.type === 'moneyline').map((m) => m.team);
  const away = mlTeams.find((t) => codes.startsWith(t)) || null;
  const home = mlTeams.find((t) => t !== away) || null;

  return {
    event: ml.event.event_ticker,
    title: ml.event.title,
    away,
    home,
    kickoff,
    ...espnFields(espn),
    final,
    detail,
    step: detail === 'game' ? FINE_STEP : HOUR,
    timeline,
    plays: plays.filter((p) => p.t >= startTs),
    markets: markets.map(({ openTime, ...m }) => ({ ...m, series: alignToTimeline(timeline, candles.get(m.ticker)) })),
  };
}
