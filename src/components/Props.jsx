import { useEffect, useState } from 'react';
import { fetchProps } from '../api.js';
import { propLine } from '../lib/analysis.js';
import { fmtOdds } from '../lib/format.js';
import Logo from './Logo.jsx';

// Player props panel: one category at a time, each player's ladder as "at least X" chips with the
// implied over/under line. Upcoming/live games show current quotes; finished games show which
// thresholds paid out. Loaded separately from the game so the charts never wait for it.
// Drafted by Claude (see prompt_log.md).

const SHOW = 8;

export default function Props({ event, onOpen }) {
  const [state, setState] = useState({ status: 'loading' });
  const [cat, setCat] = useState(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    let live = true;
    fetchProps(event)
      .then((data) => live && setState({ status: 'ok', data }))
      .catch((err) => live && setState({ status: 'error', error: err.message }));
    return () => {
      live = false;
    };
  }, [event]);

  let body;
  if (state.status === 'loading') body = <p className="loading mono small">loading player props…</p>;
  else if (state.status === 'error') body = <p className="empty small">Couldn't load player props: {state.error}</p>;
  else if (!state.data.categories.length) body = <p className="empty small">Kalshi has no player props for this game.</p>;

  const cats = state.data?.categories || [];
  const current = cats.find((c) => c.key === cat) || cats[0];
  const settled = current?.players.some((p) => p.outcome);
  const players = current ? (all ? current.players : current.players.slice(0, SHOW)) : [];

  return (
    <section className="panel props">
      <div className="panel-head">
        <h2>
          Player props{' '}
          <small>
            {settled
              ? 'settled: green = that threshold paid out · range = where the real stat landed · click a threshold for its candles'
              : 'current Kalshi quotes (not replayed) · line = where the ladder crosses 50% · bar = P(at least X) · click a threshold for its candles'}
          </small>
        </h2>
        {cats.length > 0 && (
          <div className="seg" role="group" aria-label="Prop category">
            {cats.map((c) => (
              <button key={c.key} className={c === current ? 'on' : ''} aria-pressed={c === current} onClick={() => (setCat(c.key), setAll(false))}>
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {body || (
        <>
          <ul className="prop-list">
            {players.map((p) => (
              <PlayerRow key={p.id} player={p} unit={current.unit} onOpen={onOpen} />
            ))}
          </ul>
          {current.players.length > SHOW && (
            <button className="link small-link" onClick={() => setAll((a) => !a)}>
              {all ? 'Show fewer' : `Show all ${current.players.length} players`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

function PlayerRow({ player, unit, onOpen }) {
  return (
    <li className="prop-row">
      <div className="prop-head">
        <span className="team-name">
          <Logo code={player.team} size={18} />
          {player.name}
        </span>
        <span className="mono prop-line">{headline(player, unit)}</span>
      </div>
      <div className="chips">
        {player.rungs.map((r) => (
          <Chip key={r.strike} rung={r} unit={unit} onClick={onOpen && r.ticker ? () => onOpen({ ticker: r.ticker, yes: `${player.name} ${r.at}+ ${unit}`, no: `${player.name} under ${r.at} ${unit}` }) : undefined} />
        ))}
      </div>
    </li>
  );
}

/** The one number that sums up a player's ladder. */
function headline(player, unit) {
  if (player.outcome) {
    const { lo, hi } = player.outcome;
    if (lo === null) return `under ${hi} ${unit}`;
    if (hi === null) return `${lo}+ ${unit}`;
    return hi - lo === 1 ? `${lo} ${unit}` : `${lo}–${hi - 1} ${unit}`;
  }
  if (unit === 'TD') {
    const any = player.rungs.find((r) => r.at === 1);
    return any?.cents != null ? `anytime ${Math.round(any.cents)}% (${fmtOdds(any.cents)})` : '–';
  }
  const line = propLine(player.rungs);
  if (line.kind === 'line') return `line ${line.value.toFixed(1)}`;
  if (line.kind === 'below') return `line < ${line.at}`;
  if (line.kind === 'above') return `line > ${line.at}`;
  return '–';
}

function Chip({ rung, unit, onClick }) {
  const label = `${rung.at}+`;
  if (rung.result) {
    return (
      <button className={`chip mono ${rung.result === 'yes' ? 'hit' : 'miss'}`} onClick={onClick} title={`${label} ${unit}: ${rung.result === 'yes' ? 'paid out' : 'did not pay'} · open candles`}>
        {label}
      </button>
    );
  }
  const c = rung.cents;
  return (
    <button className="chip mono" onClick={onClick} style={{ '--p': `${c ?? 0}%` }} title={c === null ? `${label} ${unit}: no price` : `${label} ${unit}: ${Math.round(c)}¢ (${fmtOdds(c)}) · open candles`}>
      {label} <b>{c === null ? '–' : `${Math.round(c)}%`}</b>
    </button>
  );
}
