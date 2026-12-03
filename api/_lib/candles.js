// OHLC candles for ONE market, for the market detail drawer. GET only, no key. Drafted by Claude.

import { dollarsToCents, getJson, KalshiError } from './kalshi.js';

export const RESOLUTIONS = {
  '1m': { period: 1, step: 60, span: 3 * 3600 }, // last 3 hours, 1-minute candles
  '5m': { period: 1, step: 300, span: 12 * 3600 }, // last 12 hours, 1-minute candles merged into 5
  '1h': { period: 60, step: 3600, span: 7 * 86400 }, // last 7 days, hourly candles
};

/**
 * One Kalshi candle -> {t, o, h, l, c, v} in cents. Uses traded prices when the period had trades;
 * otherwise a flat candle at the bid/ask midpoint (so quiet periods still show where the market sat).
 * Null when there is neither.
 */
export function toOhlc(candle) {
  const p = candle?.price || {};
  const v = Math.round(Number(candle?.volume_fp ?? candle?.volume ?? 0) || 0);
  const [o, h, l, c] = [p.open_dollars, p.high_dollars, p.low_dollars, p.close_dollars].map(dollarsToCents);
  if (o !== null && h !== null && l !== null && c !== null && v > 0) return { t: candle.end_period_ts, o, h, l, c, v };
  const bid = dollarsToCents(candle?.yes_bid?.close_dollars);
  const ask = dollarsToCents(candle?.yes_ask?.close_dollars);
  if (bid === null || ask === null || ask < bid || (bid === 0 && ask === 100)) return null;
  const mid = (bid + ask) / 2;
  return { t: candle.end_period_ts, o: mid, h: mid, l: mid, c: mid, v };
}

/** Merge consecutive candles into `step`-second buckets labelled by bucket end (Kalshi's convention). */
export function mergeCandles(candles, step) {
  const out = [];
  for (const k of candles) {
    const t = Math.ceil(k.t / step) * step;
    const last = out[out.length - 1];
    if (last && last.t === t) {
      last.h = Math.max(last.h, k.h);
      last.l = Math.min(last.l, k.l);
      last.c = k.c;
      last.v += k.v;
    } else out.push({ ...k, t });
  }
  return out;
}

const TICKER = /^KXNFL[A-Z0-9]+-[A-Z0-9]+(-[A-Z0-9.]+)+$/;

/**
 * @param {string} ticker  any NFL market ticker (game, spread, total or player prop)
 * @param {{res?: string, end?: number, now?: number}} opts  end = last timestamp to show (unix s)
 */
export async function loadCandles(ticker, { res = '1h', end, now = Math.floor(Date.now() / 1000) } = {}) {
  const t = String(ticker || '').toUpperCase();
  if (!TICKER.test(t)) throw new KalshiError(`Not an NFL market ticker: ${ticker}`, 400);
  const r = RESOLUTIONS[res];
  if (!r) throw new KalshiError(`Unknown resolution: ${res}`, 400);
  const endTs = Math.min(now, Number.isFinite(end) && end > 0 ? end : now);

  const [info, data] = await Promise.all([
    getJson(`/markets/${t}`, {}, { allow404: true }),
    getJson('/markets/candlesticks', { market_tickers: t, start_ts: endTs - r.span, end_ts: endTs, period_interval: r.period }, { timeoutMs: 12000 }),
  ]);
  if (!info?.market) throw new KalshiError(`No Kalshi market ${t}`, 404);
  const m = info.market;
  const raw = (data.markets?.[0]?.candlesticks || []).map(toOhlc).filter(Boolean).sort((a, b) => a.t - b.t);
  return {
    ticker: t,
    title: m.yes_sub_title || m.title,
    res,
    status: m.status,
    result: m.result || null,
    bid: dollarsToCents(m.yes_bid_dollars),
    ask: dollarsToCents(m.yes_ask_dollars),
    last: dollarsToCents(m.last_price_dollars),
    volume: Math.round(Number(m.volume_fp ?? m.volume ?? 0) || 0),
    candles: r.step === r.period * 60 ? raw : mergeCandles(raw, r.step),
  };
}
