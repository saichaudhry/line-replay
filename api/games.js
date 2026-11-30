import { listGames } from './_lib/kalshi.js';
import { respond } from './_lib/respond.js';

// GET /api/games[?past=1] -> { games: [...] }   upcoming/live, or finished in the last 3 weeks
export function GET(request) {
  const past = request ? new URL(request.url).searchParams.get('past') === '1' : false;
  return respond(async () => ({ games: await listGames({ past }) }), past ? 300 : 60);
}
