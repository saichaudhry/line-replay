// ESPN public scoreboard: real kickoff times and final scores. No key. (Drafted by Claude.)
// Kalshi has no kickoff time (its NFL time field is the EXPECTED END of the game, and on 11-29 it
// even swapped two games' slots) and no score, so ESPN fills both gaps. ESPN is optional:
// every failure returns "no data" and the app falls back to Kalshi's estimate.

const SCOREBOARD = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard';
const TO_KALSHI = { WSH: 'WAS', JAX: 'JAC' }; // the only codes that differ (checked 2026-11-30)
const MONTHS = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12' };

export const kalshiCode = (espnCode) => TO_KALSHI[espnCode] || espnCode;

/** "26NOV29BALHOU" -> "20261129". Kalshi's ticker date is the US local game date, which is what ESPN's ?dates= expects. */
export function espnDate(suffix) {
  const m = /^(\d{2})([A-Z]{3})(\d{2})/.exec(suffix);
  return m && MONTHS[m[2]] ? `20${m[1]}${MONTHS[m[2]]}${m[3]}` : null;
}

/**
 * ESPN scoreboard JSON -> games keyed by Kalshi-style "AWAYHOME" codes.
 * @returns {Map<string, {kickoff:number, state:'pre'|'in'|'post', completed:boolean, away:{code,score}, home:{code,score}}>}
 */
export function parseScoreboard(json) {
  const out = new Map();
  for (const ev of json?.events || []) {
    const comp = ev.competitions?.[0];
    const side = (s) => comp?.competitors?.find((c) => c.homeAway === s);
    const a = side('away');
    const h = side('home');
    if (!a || !h) continue;
    const team = (c) => ({ code: kalshiCode(c.team?.abbreviation), score: c.score === undefined || c.score === '' ? null : Number(c.score) });
    const away = team(a);
    const home = team(h);
    out.set(`${away.code}${home.code}`, {
      id: ev.id ?? null,
      kickoff: Math.floor(Date.parse(ev.date) / 1000),
      state: ev.status?.type?.state || 'pre',
      completed: Boolean(ev.status?.type?.completed),
      away,
      home,
    });
  }
  return out;
}

const cache = new Map(); // date -> { at, games } ; lives as long as the warm function instance
const CACHE_MS = 60_000;

/** All games ESPN lists for one date (YYYYMMDD). Never throws: returns an empty Map on any failure. */
export async function scoreboard(date) {
  if (!date) return new Map();
  const hit = cache.get(date);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.games;
  try {
    const res = await fetch(`${SCOREBOARD}?dates=${date}`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return new Map();
    const games = parseScoreboard(await res.json());
    cache.set(date, { at: Date.now(), games });
    return games;
  } catch {
    return new Map();
  }
}

/** The ESPN record for one Kalshi game suffix (e.g. "26NOV29BALHOU"), or null. */
export async function espnGame(suffix) {
  const games = await scoreboard(espnDate(suffix));
  return games.get(suffix.slice(7)) || null;
}

/** Score/kickoff fields the API returns, from an ESPN record (or nulls). */
export function espnFields(g) {
  if (!g) return { kickoffSource: 'estimate', score: null, state: null };
  return {
    kickoffSource: 'espn',
    state: g.state,
    score: g.state === 'pre' ? null : { away: g.away.score, home: g.home.score, completed: g.completed },
  };
}

const SUMMARY = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary';

/**
 * ESPN game summary JSON -> scoring plays with their real wall-clock time, oldest first.
 * ESPN's scoringPlays list has quarter + game clock but no real time; the same play inside
 * drives[].plays[] carries `wallclock`, so the two are joined by play id. Plays without a
 * wallclock are dropped (they can't be placed on a price timeline).
 * @returns {{t:number, team:string, kind:string, away:number, home:number, period:number, clock:string, text:string}[]}
 */
export function parseScoringPlays(json) {
  const wall = new Map();
  const drives = [...(json?.drives?.previous || []), ...(json?.drives?.current ? [json.drives.current] : [])];
  for (const d of drives) for (const p of d.plays || []) if (p.wallclock) wall.set(String(p.id), Math.floor(Date.parse(p.wallclock) / 1000));
  return (json?.scoringPlays || [])
    .map((s) => ({
      t: wall.get(String(s.id)),
      team: kalshiCode(s.team?.abbreviation),
      kind: s.type?.abbreviation || 'SC',
      away: Number(s.awayScore),
      home: Number(s.homeScore),
      period: s.period?.number ?? null,
      clock: s.clock?.displayValue || '',
      text: s.text || '',
    }))
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.away) && Number.isFinite(p.home))
    .sort((a, b) => a.t - b.t);
}

/** Scoring plays for one ESPN game id. Never throws: returns [] on any failure. */
export async function scoringPlays(id) {
  if (!id) return [];
  const key = `plays:${id}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.games;
  try {
    const res = await fetch(`${SUMMARY}?event=${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return [];
    const plays = parseScoringPlays(await res.json());
    cache.set(key, { at: Date.now(), games: plays });
    return plays;
  } catch {
    return [];
  }
}
