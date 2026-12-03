import { fmtCents, fmtOdds } from '../lib/format.js';
import Logo from './Logo.jsx';

// Every Kalshi price for the game at the selected step: moneyline, each spread rung and each
// total rung, in cents and as American odds. The rung closest to 50¢ is the "main" line.
// Drafted by Claude (see prompt_log.md).

/** Rows for one market family at step i, with the rung nearest 50¢ flagged as the main line. */
export function boardRows(markets, i, label, sort) {
  const rows = markets
    .map((m) => ({ key: m.ticker, label: label(m), team: m.team, cents: m.series[i] ?? null, bid: m.bid, ask: m.ask }))
    .sort(sort);
  let best = null;
  for (const r of rows) if (r.cents !== null && (best === null || Math.abs(r.cents - 50) < Math.abs(best.cents - 50))) best = r;
  return rows.map((r) => ({ ...r, main: rows.length > 2 && r === best }));
}

const byPriceDesc = (a, b) => (b.cents ?? -1) - (a.cents ?? -1);

export default function PriceBoard({ game, idx, onOpen }) {
  const of = (type) => game.markets.filter((m) => m.type === type);
  const ml = boardRows(of('moneyline'), idx, (m) => m.team, (a, b) => (a.team === game.away ? -1 : b.team === game.away ? 1 : 0));
  const spreads = boardRows(of('spread'), idx, (m) => `${m.team} −${m.strike}`, byPriceDesc);
  const totals = boardRows(of('total'), idx, (m) => `Over ${m.strike}`, (a, b) => byPriceDesc(a, b));
  const other = (team) => (team === game.home ? game.away : game.home);
  const byTicker = new Map(game.markets.map((m) => [m.ticker, m]));
  // What "Yes" and "No" mean for each market, for the detail drawer.
  const sides = (r) => {
    const m = byTicker.get(r.key);
    if (m.type === 'moneyline') return { yes: `${m.team} win`, no: `${other(m.team)} win` };
    if (m.type === 'spread') return { yes: `${m.team} −${m.strike}`, no: `${other(m.team)} +${m.strike}` };
    return { yes: `Over ${m.strike}`, no: `Under ${m.strike}` };
  };
  const open = onOpen ? (r) => onOpen({ ticker: r.key, ...sides(r) }) : null;
  return (
    <div className="board">
      <Column title="Moneyline" rows={ml} logos open={open} />
      <Column title="Spread" note="team wins by more than" rows={spreads} logos open={open} />
      <Column title="Total points" rows={totals} open={open} />
    </div>
  );
}

function Column({ title, note, rows, logos, open }) {
  return (
    <div className="board-col">
      <h3>
        {title} {note && <small>{note}</small>}
      </h3>
      {rows.length === 0 ? (
        <p className="empty small">No markets.</p>
      ) : (
        <table className="mono">
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.key}
                className={`${r.main ? 'main' : ''} ${open ? 'clickable' : ''}`}
                title={open ? 'Open price candles' : undefined}
                tabIndex={open ? 0 : undefined}
                onClick={open ? () => open(r) : undefined}
                onKeyDown={open ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open(r)) : undefined}
              >
                <td className="board-label">
                  {logos && <Logo code={r.team} size={16} />}
                  {r.label}
                </td>
                <td className="num">{fmtCents(r.cents)}</td>
                <td className="num odds">{fmtOdds(r.cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
