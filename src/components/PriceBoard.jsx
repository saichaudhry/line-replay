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

export default function PriceBoard({ game, idx }) {
  const of = (type) => game.markets.filter((m) => m.type === type);
  const ml = boardRows(of('moneyline'), idx, (m) => m.team, (a, b) => (a.team === game.away ? -1 : b.team === game.away ? 1 : 0));
  const spreads = boardRows(of('spread'), idx, (m) => `${m.team} −${m.strike}`, byPriceDesc);
  const totals = boardRows(of('total'), idx, (m) => `Over ${m.strike}`, (a, b) => byPriceDesc(a, b));
  return (
    <div className="board">
      <Column title="Moneyline" rows={ml} logos />
      <Column title="Spread" note="team wins by more than" rows={spreads} logos />
      <Column title="Total points" rows={totals} />
    </div>
  );
}

function Column({ title, note, rows, logos }) {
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
              <tr key={r.key} className={r.main ? 'main' : ''} title={r.main ? 'Closest to 50¢: the main line' : undefined}>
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
