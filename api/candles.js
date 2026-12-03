import { loadCandles } from './_lib/candles.js';
import { respond } from './_lib/respond.js';

// GET /api/candles?ticker=KXNFLGAME-26DEC03KCLAR-KC&res=1m|5m|1h[&start=UNIX][&end=UNIX]
//   -> { ticker, title, res, start, end, status, result, bid, ask, last, volume, candles: [{ t, o, h, l, c, v }] }
// start (1m/5m) pins the window to the game: kickoff -> final.
export function GET(request) {
  const q = new URL(request.url).searchParams;
  const num = (k) => (q.get(k) ? Number(q.get(k)) : undefined);
  return respond(() => loadCandles(q.get('ticker'), { res: q.get('res') || '1h', start: num('start'), end: num('end') }), q.get('res') === '1h' ? 120 : 30);
}
