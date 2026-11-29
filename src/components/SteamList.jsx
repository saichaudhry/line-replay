import { fmtHour } from '../lib/format.js';

export default function SteamList({ moves, timeline, team, setIdx }) {
  if (!moves.length) return <p className="empty small">No moves of 4¢+ within 3 hours.</p>;
  return (
    <ol className="steam">
      {moves.slice(0, 8).map((m) => (
        <li key={`${m.start}-${m.end}`}>
          <button onClick={() => setIdx(m.end)}>
            <span className={`mono chg ${m.change > 0 ? 'up' : 'down'}`}>
              {m.change > 0 ? '▲' : '▼'} {Math.abs(m.change).toFixed(1)}¢
            </span>
            <span>
              {team} {m.from.toFixed(1)} → {m.to.toFixed(1)}
            </span>
            <small className="mono">{fmtHour(timeline[m.start])}</small>
          </button>
        </li>
      ))}
    </ol>
  );
}
