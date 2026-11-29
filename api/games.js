import { listGames } from './_lib/kalshi.js';
import { respond } from './_lib/respond.js';

// GET /api/games -> { games: [...] }
export function GET() {
  return respond(async () => ({ games: await listGames() }), 60);
}
