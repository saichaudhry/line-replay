// Player props for one game: Kalshi's per-player ladders ("Matthew Stafford: 225+") for passing,
// rushing and receiving yards, receptions and touchdowns. GET only, no key. Drafted by Claude.
//
// Each player's rungs are cumulative, P(stat > strike), the same shape as the spread and totals
// ladders, so the frontend reuses Sai's marginPmf/medianMargin to find the implied line.
// These are current quotes (a snapshot), not replayed history: a game can have 400+ prop markets,
// and fetching candles for all of them would be ~20 extra Kalshi calls per page view.

import { dollarsToCents, gameSuffix, getJson, KalshiError, teamFromTicker } from './kalshi.js';

export const PROP_SERIES = [
  { key: 'pass', series: 'KXNFLPASSYDS', label: 'Passing yds', unit: 'yds' },
  { key: 'rush', series: 'KXNFLRSHYDS', label: 'Rushing yds', unit: 'yds' },
  { key: 'rec', series: 'KXNFLRECYDS', label: 'Receiving yds', unit: 'yds' },
  { key: 'recs', series: 'KXNFLREC', label: 'Receptions', unit: 'rec' },
  { key: 'td', series: 'KXNFLTD', label: 'Touchdowns', unit: 'TD' },
];

/**
 * Price of one prop market in cents: the bid/ask midpoint when the book is two-sided, else the
 * last trade, but only if the market has ever traded (an untraded market reports last = "0.0000",
 * which is not a 0¢ price). Null when there is no usable price.
 */
export function propCents(m) {
  const bid = dollarsToCents(m.yes_bid_dollars);
  const ask = dollarsToCents(m.yes_ask_dollars);
  if (bid !== null && ask !== null && bid > 0 && ask < 100 && ask >= bid) return (bid + ask) / 2;
  const volume = Number(m.volume_fp ?? m.volume ?? 0);
  const last = dollarsToCents(m.last_price_dollars);
  return last !== null && last > 0 && volume > 0 ? last : null;
}

/** Which of the game's teams a player belongs to, from the ticker's player segment ("LARMSTAFFORD9"). */
export function playerTeam(playerSegment, teams) {
  // Longest code first, so a 3-letter code is never shadowed by a 2-letter one.
  return [...teams].filter(Boolean).sort((a, b) => b.length - a.length).find((t) => playerSegment.startsWith(t)) || null;
}

/**
 * Where a settled player's real stat landed, from which rungs paid out.
 * Rung `at` = the threshold shown to users (strike 224.5 -> "225+").
 * @returns {{lo:number|null, hi:number|null}|null} lo <= stat < hi (null = open end), or null if unsettled
 */
export function settledRange(rungs) {
  const settled = rungs.filter((r) => r.result === 'yes' || r.result === 'no');
  if (!settled.length) return null;
  const yes = settled.filter((r) => r.result === 'yes').map((r) => r.at);
  const no = settled.filter((r) => r.result === 'no').map((r) => r.at);
  return { lo: yes.length ? Math.max(...yes) : null, hi: no.length ? Math.min(...no) : null };
}

/** One series' event JSON -> players with sorted rungs, most-traded player first. */
export function parsePropEvent(event, teams) {
  const byPlayer = new Map();
  for (const m of event?.markets || []) {
    const parts = String(m.ticker).split('-');
    if (parts.length < 4 || m.floor_strike === undefined || m.floor_strike === null) continue;
    const id = parts[parts.length - 2];
    if (!byPlayer.has(id)) {
      const name = String(m.yes_sub_title || id).split(':')[0].trim();
      byPlayer.set(id, { id, name, team: playerTeam(id, teams), volume: 0, rungs: [] });
    }
    const p = byPlayer.get(id);
    p.volume += Number(m.volume_fp ?? m.volume ?? 0) || 0;
    p.rungs.push({
      strike: m.floor_strike,
      at: Math.ceil(m.floor_strike),
      ticker: m.ticker,
      open: m.status === 'active',
      cents: m.status === 'active' ? propCents(m) : null,
      result: m.result === 'yes' || m.result === 'no' ? m.result : null,
    });
  }
  const players = [...byPlayer.values()].map((p) => {
    p.rungs.sort((a, b) => a.strike - b.strike);
    // Mid-game, Kalshi can resolve rungs that are already reached while the rest keep trading.
    // Only call it a final outcome once no rung is still open.
    return { ...p, volume: Math.round(p.volume), outcome: p.rungs.some((r) => r.open) ? null : settledRange(p.rungs) };
  });
  return players.sort((a, b) => b.volume - a.volume);
}

/**
 * Every prop category Kalshi lists for a game. Categories with no event (404) are left out.
 * @param {string} eventTicker the game's KXNFLGAME-<suffix> ticker
 */
export async function loadProps(eventTicker) {
  const suffix = gameSuffix(eventTicker);
  const [ml, ...events] = await Promise.all([
    getJson(`/events/KXNFLGAME-${suffix}`, { with_nested_markets: true }, { allow404: true }),
    ...PROP_SERIES.map((s) => getJson(`/events/${s.series}-${suffix}`, { with_nested_markets: true }, { allow404: true })),
  ]);
  if (!ml) throw new KalshiError(`No NFL game ${suffix}`, 404);
  const codes = suffix.slice(7);
  const teams = (ml.event.markets || []).map((m) => teamFromTicker(m.ticker));
  const away = teams.find((t) => codes.startsWith(t)) || null;
  const home = teams.find((t) => t !== away) || null;

  const categories = PROP_SERIES.flatMap((s, i) => {
    const players = events[i] ? parsePropEvent(events[i].event, [away, home]) : [];
    return players.length ? [{ key: s.key, label: s.label, unit: s.unit, players }] : [];
  });
  return { event: ml.event.event_ticker, away, home, categories };
}
