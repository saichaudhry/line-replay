import { fmtDay, fmtOdds } from '../lib/format.js';
import Logo from './Logo.jsx';

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export default function GamePicker({ games, onPick, past = false }) {
  if (!games.length)
    return <p className="empty">{past ? 'No finished NFL games on Kalshi in the last 3 weeks.' : 'Kalshi has no open NFL games right now. Check back closer to the weekend.'}</p>;
  const byDay = new Map();
  for (const g of games) {
    const day = fmtDay(g.kickoff);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(g);
  }
  return (
    <div className="picker">
      {[...byDay].map(([day, list]) => (
        <section key={day}>
          <h2 className="day mono">{day}</h2>
          <div className="cards">
            {list.map((g) => (
              <button key={g.event} className={`card ${g.final ? 'past' : ''}`} onClick={() => onPick(g.event)}>
                <TeamRow team={g.away} score={g.score?.away} final={g.final} />
                <TeamRow team={g.home} score={g.score?.home} final={g.final} home />
                <small className="card-foot mono">{footer(g)}</small>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function footer(g) {
  if (g.final) return g.score ? 'final' : 'final · score unavailable';
  if (g.state === 'in') return 'live now';
  return g.kickoff ? `${g.kickoffSource === 'espn' ? '' : 'est. '}${timeFmt.format(new Date(g.kickoff))}` : '';
}

/** Upcoming/live: the team's moneyline price. Finished: the final score, winner highlighted. */
function TeamRow({ team, home, score, final }) {
  if (!team) return null;
  const mid = team.bid !== null && team.ask !== null ? Math.round((team.bid + team.ask) / 2) : null;
  const live = score !== undefined && score !== null;
  return (
    <div className={`team-row ${final && team.won ? 'won' : ''} ${final && team.won === false ? 'lost' : ''}`}>
      <span className="team-name">
        <Logo code={team.code} />
        {home && <span className="at">@ </span>}
        {team.name}
      </span>
      {final || live ? (
        <span className="mono price">{live ? score : '–'}</span>
      ) : (
        <span className="mono price" title="Kalshi moneyline (bid/ask midpoint) and the same price as American odds">
          {mid === null ? '–' : `${mid}%`}
          {mid !== null && <small className="odds">{fmtOdds(mid)}</small>}
        </span>
      )}
    </div>
  );
}
