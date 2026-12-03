import { boardRows } from './PriceBoard.jsx';
import Logo from './Logo.jsx';

// Two-sided main lines at the selected step: ML, the spread rung nearest 50¢ and the total rung
// nearest 50¢. Every price is a button that opens that market's detail drawer. Drafted by Claude.

export default function MainLines({ game, idx, onOpen }) {
  const of = (type) => game.markets.filter((m) => m.type === type);
  const mlAway = of('moneyline').find((m) => m.team === game.away);
  const mlHome = of('moneyline').find((m) => m.team === game.home);
  const spread = pickMain(of('spread'), idx);
  const total = pickMain(of('total'), idx);
  const other = (team) => (team === game.home ? game.away : game.home);
  const at = (m) => m?.series[idx] ?? null;

  return (
    <div className="lines mono">
      <span className="lines-k">ML</span>
      <Btn team={game.away} label={game.away} cents={at(mlAway)} onClick={() => mlAway && onOpen(open(mlAway, `${game.away} win`, `${game.home} win`))} />
      <Btn team={game.home} label={game.home} cents={at(mlHome)} onClick={() => mlHome && onOpen(open(mlHome, `${game.home} win`, `${game.away} win`))} tone="b" />

      <span className="lines-k">SPR</span>
      {spread ? (
        <>
          <Btn team={spread.team} label={`${spread.team} −${spread.strike}`} cents={at(spread)} onClick={() => onOpen(open(spread, `${spread.team} −${spread.strike}`, `${other(spread.team)} +${spread.strike}`))} />
          <Btn team={other(spread.team)} label={`${other(spread.team)} +${spread.strike}`} cents={flip(at(spread))} onClick={() => onOpen(open(spread, `${spread.team} −${spread.strike}`, `${other(spread.team)} +${spread.strike}`))} tone="b" />
        </>
      ) : (
        <span className="lines-none">no spread markets</span>
      )}

      <span className="lines-k">TOT</span>
      {total ? (
        <>
          <Btn label={`O ${total.strike}`} cents={at(total)} onClick={() => onOpen(open(total, `Over ${total.strike}`, `Under ${total.strike}`))} />
          <Btn label={`U ${total.strike}`} cents={flip(at(total))} onClick={() => onOpen(open(total, `Over ${total.strike}`, `Under ${total.strike}`))} tone="b" />
        </>
      ) : (
        <span className="lines-none">no total markets</span>
      )}
    </div>
  );
}

const flip = (c) => (c === null ? null : 100 - c);
const open = (m, yes, no) => ({ ticker: m.ticker, yes, no });

/** The market whose price at step i is closest to 50¢ (the main line), or null. */
function pickMain(markets, i) {
  const main = boardRows(markets, i, () => '', () => 0).find((r) => r.main);
  return main ? markets.find((m) => m.ticker === main.key) : markets.length ? markets[0] : null;
}

function Btn({ team, label, cents, onClick, tone = 'a' }) {
  return (
    <button className={`line-btn ${tone}`} onClick={onClick} title="Open price candles">
      <span className="line-label">
        {team && <Logo code={team} size={16} />}
        {label}
      </span>
      <b>{cents === null ? '–' : Number.isInteger(cents) ? cents : cents.toFixed(1)}</b>
    </button>
  );
}
