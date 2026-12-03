// Frontend -> our backend (never straight to Kalshi). Turns every failure into an Error
// whose message is safe to show the user.
async function getJson(path) {
  let res;
  try {
    res = await fetch(path);
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok) throw new Error(body?.error || `Server error (HTTP ${res.status})`);
  return body;
}

export const fetchGames = (past = false) => getJson(past ? '/api/games?past=1' : '/api/games').then((b) => b.games);
export const fetchGame = (event, detail = 'week') => getJson(`/api/game?event=${encodeURIComponent(event)}${detail === 'game' ? '&detail=game' : ''}`);
export const fetchCandles = (ticker, res, { start, end } = {}) =>
  getJson(`/api/candles?ticker=${encodeURIComponent(ticker)}&res=${res}${start ? `&start=${Math.floor(start)}` : ''}${end ? `&end=${Math.floor(end)}` : ''}`);
export const fetchProps = (event) => getJson(`/api/props?event=${encodeURIComponent(event)}`);
