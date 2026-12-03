import { loadCandles } from './_lib/candles.js';
import { respond } from './_lib/respond.js';

// GET /api/candles?ticker=KXNFLGAME-26DEC03KCLAR-KC&res=1m|5m|1h[&end=UNIX]
//   -> { ticker, title, res, status, result, bid, ask, last, volume, candles: [{ t, o, h, l, c, v }] }
export function GET(request) {
  const q = new URL(request.url).searchParams;
  const end = q.get('end') ? Number(q.get('end')) : undefined;
  return respond(() => loadCandles(q.get('ticker'), { res: q.get('res') || '1h', end }), q.get('res') === '1h' ? 120 : 30);
}
