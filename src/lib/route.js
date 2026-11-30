// URL-hash routing, kept pure so it can be tested (drafted by Claude).
//   #/  upcoming · #/past, #/past/1, #/past/2  finished games this week / last week / 2 weeks ago
//   #/KXNFLGAME-26NOV29BALHOU  one game

export const MAX_WEEKS_AGO = 2;

/**
 * Hash -> route string, or null for the home page. Never throws: a malformed percent-escape
 * (e.g. a link mangled by a chat app) falls back to the raw text, which the API then rejects
 * with a normal "not an NFL game ticker" message. (REVIEW.md F1: this used to blank the page.)
 */
export function parseHash(hash) {
  const raw = String(hash || '').replace(/^#\/?/, '');
  let route;
  try {
    route = decodeURIComponent(raw);
  } catch {
    route = raw;
  }
  return route || null;
}

export const isPast = (route) => route === 'past' || /^past\/\d$/.test(route || '');
export const pastWeek = (route) => Math.min(Number((route || '').split('/')[1] || 0), MAX_WEEKS_AGO);
