import { useEffect, useState } from 'react';
import { fetchCandles } from '../api.js';
import { fmtOdds } from '../lib/format.js';
import CandleChart from './CandleChart.jsx';
import { quietMarket } from '../lib/chart.js';

// Side drawer for one market: both sides of the book, and its candle chart at 1m / 5m / 1h.
// Opened by clicking any line on the game page (moneyline, spread, total or a player prop).
// Drafted by Claude (see prompt_log.md).

const RES = [
  ['1m', '1M'],
  ['5m', '5M'],
  ['1h', '1H'],
];

export default function MarketDrawer({ market, range = {}, plays = [], home, onClose }) {
  // Games that have started open on 5-minute candles over the game itself; upcoming ones on hourly.
  const pinned = Boolean(range.start);
  const [res, setRes] = useState(market.res || (pinned ? '5m' : '1h'));
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    fetchCandles(market.ticker, res, range)
      .then((data) => live && setState({ status: 'ok', data }))
      .catch((err) => live && setState({ status: 'error', error: err.message }));
    return () => {
      live = false;
    };
  }, [market.ticker, res, range]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Right after a 1M/5M/1H click, state still holds the previous resolution's candles until the
  // effect above resets it; treat that frame as loading so old candles never get the new label.
  const loading = state.status === 'loading' || (state.status === 'ok' && state.data.res !== res);
  const d = state.data;
  const settled = d && d.status !== 'active';
  // "No" on this market is the other side of the line: 100 − the Yes bid/ask.
  const yes = d && !settled ? side(d.bid, d.ask) : null;
  const no = d && !settled ? side(d.ask === null ? null : 100 - d.ask, d.bid === null ? null : 100 - d.bid) : null;

  return (
    <aside className="drawer" role="dialog" aria-label={`${market.yes} market detail`}>
      <div className="drawer-head">
        <div>
          <small className="mono muted">{market.ticker}</small>
          <h3>{market.yes}</h3>
        </div>
        <button className="close" onClick={onClose} aria-label="Close market detail">
          ×
        </button>
      </div>

      {d && settled ? (
        <p className="settled mono">
          settled · {d.result === 'yes' ? `${market.yes} ✓` : d.result === 'no' ? `${market.no} ✓` : d.status}
        </p>
      ) : (
        <div className="sides">
          <Side label={market.yes} q={yes} tone="a" />
          <Side label={market.no} q={no} tone="b" />
        </div>
      )}
      {d && (
        <p className="muted small mono">
          last {d.last ?? '–'}¢ · volume {d.volume.toLocaleString()} contracts
        </p>
      )}

      <div className="panel-head">
        <strong className="small">Price candles</strong>
        <div className="seg" role="group" aria-label="Candle size">
          {RES.map(([v, l]) => (
            <button key={v} className={v === res ? 'on' : ''} aria-pressed={v === res} onClick={() => setRes(v)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {loading ? (
        <p className="loading mono small">loading candles…</p>
      ) : state.status === 'error' ? (
        <p className="empty small">Couldn't load candles: {state.error}</p>
      ) : (
        <>
        {(() => {
          const q = quietMarket(d.candles);
          if (!q) return null;
          const range = q.lo === q.hi ? `${fmtC(q.lo)}¢` : `${fmtC(q.lo)}–${fmtC(q.hi)}¢`;
          return (
            <p className="quiet small" role="note">
              <b>Quiet line.</b> The price stayed at {range} in this window ({q.volume.toLocaleString()} contracts).{' '}
              {q.longShot
                ? 'Far-off lines like this are long shots the market never doubted, so there is little to see. The highlighted main line on the board is where the action was.'
                : 'Try a longer window (1H) or a busier line.'}
            </p>
          );
        })()}
        <CandleChart key={res} candles={d.candles} plays={res === '1h' ? [] : plays} home={home} res={res} />
        </>
      )}
      <p className="muted small">
        {res === '1h' ? 'Hourly, last 7 days' : `${res === '5m' ? '5-minute' : '1-minute'}, ${pinned ? 'kickoff to final' : res === '5m' ? 'last 12 hours' : 'last 3 hours'}`}. Green = closed
        higher (hollow), red = lower. Scroll or use − / + to zoom, drag to pan, hover for open/high/low/close.
        {plays.length > 0 && res !== '1h' ? ' Dashed lines = scoring plays.' : ''}
      </p>
    </aside>
  );
}

const fmtC = (c) => (Number.isInteger(c) ? String(c) : c.toFixed(1));

function side(bid, ask) {
  return { bid, ask, mid: bid !== null && ask !== null ? (bid + ask) / 2 : null };
}

function Side({ label, q, tone }) {
  return (
    <div className={`side ${tone}`}>
      <span className="side-label">{label}</span>
      <strong className="mono">{q?.mid === null || !q ? '–' : `${q.mid.toFixed(1)}%`}</strong>
      <small className="mono">
        bid {q?.bid ?? '–'} · ask {q?.ask ?? '–'} · {fmtOdds(q?.ask ?? null)}
      </small>
    </div>
  );
}
