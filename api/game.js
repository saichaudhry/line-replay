import { loadGame } from './_lib/kalshi.js';
import { respond } from './_lib/respond.js';

// GET /api/game?event=KXNFLGAME-26NOV29BALHOU -> { event, home, away, kickoff, timeline, markets }
export function GET(request) {
  const event = new URL(request.url).searchParams.get('event');
  return respond(() => loadGame(event), 120);
}
