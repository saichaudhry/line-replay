import { fmtDay } from '../lib/format.js';

export default function GamePicker({ games, onPick }) {
  if (!games.length) return <p className="empty">Kalshi has no open NFL games right now. Check back closer to the weekend.</p>;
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
              <button key={g.event} className="card" onClick={() => onPick(g.event)}>
                <TeamRow team={g.away} />
                <TeamRow team={g.home} home />
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function TeamRow({ team, home }) {
  if (!team) return null;
  const mid = team.bid !== null && team.ask !== null ? Math.round((team.bid + team.ask) / 2) : null;
  return (
    <div className="team-row">
      <span>
        {home && <span className="at">@ </span>}
        {team.name}
      </span>
      <span className="mono price">{mid === null ? '–' : `${mid}%`}</span>
    </div>
  );
}
