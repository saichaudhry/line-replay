import { loadProps } from './_lib/props.js';
import { respond } from './_lib/respond.js';

// GET /api/props?event=KXNFLGAME-26DEC03KCLAR
//   -> { event, away, home, categories: [{ key, label, unit, players: [{ name, team, volume, rungs, outcome }] }] }
export function GET(request) {
  const event = new URL(request.url).searchParams.get('event');
  return respond(() => loadProps(event), 60);
}
