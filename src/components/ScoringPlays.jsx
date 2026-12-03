import { playSwings } from '../lib/analysis.js';
import Logo from './Logo.jsx';

// Every scoring play (ESPN) with how the home moneyline reacted: price 2 minutes before the
// play vs 3 minutes after. Click one to jump the replay there. Drafted by Claude (see prompt_log.md).

export default function ScoringPlays({ game, series, idx, setIdx }) {
  const swings = playSwings(game.plays, game.timeline, series);
  if (!swings.length) return null;
  // The play the replay is currently "after", so the strip follows the scrubber.
  let current = -1;
  swings.forEach((s, n) => {
    if (s.i <= idx) current = n;
  });
  const biggest = swings.reduce((best, s) => (s.change !== null && Math.abs(s.change) > Math.abs(best?.change ?? 0) ? s : best), null);

  return (
    <div className="plays">
      <ol className="play-strip">
        {swings.map((s, n) => (
          <li key={s.play.t}>
            <button
              className={`play-chip ${s.play.team === game.home ? 'home' : 'away'} ${n === current ? 'on' : ''}`}
              onClick={() => setIdx(Math.min(game.timeline.length - 1, s.i + 3))}
              title={`${s.play.text} · jump to 3 min after`}
            >
              <span className="mono muted">
                {s.play.period > 4 ? 'OT' : `Q${s.play.period}`} {s.play.clock}
              </span>
              <span className="play-what">
                <Logo code={s.play.team} size={14} /> {s.play.kind}
                {s === biggest && <em title="Biggest market reaction to a score"> ⚡</em>}
              </span>
              <span className="mono">
                {s.play.away}–{s.play.home}
              </span>
              <span className={`mono swing ${s.change > 0 ? 'up' : s.change < 0 ? 'down' : ''}`}>
                {s.change === null ? '–' : `${game.home} ${s.change > 0 ? '+' : ''}${Math.round(s.change)}¢`}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
