import { loadGame } from './_lib/kalshi.js';
import { respond } from './_lib/respond.js';

// GET /api/game?event=KXNFLGAME-26NOV29BALHOU[&detail=game]
//   -> { event, home, away, kickoff, final, detail, step, timeline, markets }
// detail=game returns 5-minute steps around kickoff instead of a week of hourly data.
export function GET(request) {
  const params = new URL(request.url).searchParams;
  const detail = params.get('detail') === 'game' ? 'game' : 'week';
  return respond(() => loadGame(params.get('event'), { detail }), detail === 'game' ? 30 : 120);
}
