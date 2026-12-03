import { useEffect, useRef, useState } from 'react';
import { initialView, niceTicks, panView, zoomView } from '../lib/chart.js';

// Candlestick chart in plain SVG: price candles, volume bars, last-price tag, scoring-play markers
// and a crosshair with price/time labels and an OHLC readout. Scroll (or − / +) zooms around the
// pointer, dragging pans. Prices are cents (= implied %). Drafted by Claude (see prompt_log.md).

const W = 600;
const H = 300;
const PAD = { l: 8, r: 46, t: 14, b: 22 };
const VOL_H = 40;
const dayTime = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export default function CandleChart({ candles, plays = [], home, res = '1h' }) {
  const n = candles.length;
  const [view, setView] = useState(() => initialView(n));
  const [hover, setHover] = useState(null);
  const svgRef = useRef(null);
  const drag = useRef(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  // Wheel zoom needs a non-passive listener so the page doesn't scroll while zooming the chart.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * W; // pointer in viewBox units
      const frac = Math.min(1, Math.max(0, (px - PAD.l) / (W - PAD.l - PAD.r)));
      setView((v) => zoomView(v, n, e.deltaY > 0 ? 1.25 : 0.8, frac));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [n]);

  if (!n) return <p className="empty small">No trades or quotes in this window.</p>;

  const [a, b] = view;
  const shown = candles.slice(a, b);
  // The hovered slot is relative to the window, so after a zoom it can point past the end: clamp it.
  const hov = hover === null ? null : Math.min(hover, shown.length - 1);
  const lo = Math.min(...shown.map((k) => k.l));
  const hi = Math.max(...shown.map((k) => k.h));
  const pad = Math.max(1, (hi - lo) * 0.08);
  // A flat line still gets a few cents of room; prices are 0..100 so the axis never leaves that.
  const [y0, y1] = hi - lo < 4 ? [(hi + lo) / 2 - 2 - pad, (hi + lo) / 2 + 2 + pad] : [lo - pad, hi + pad];
  const yMin = Math.max(0, y1 > 100 ? y0 - (y1 - 100) : y0);
  const yMax = Math.min(100, y0 < 0 ? y1 - y0 : y1);
  const plotH = H - PAD.t - PAD.b - VOL_H;
  const plotW = W - PAD.l - PAD.r;
  const slot = plotW / shown.length;
  const x = (i) => PAD.l + slot * (i + 0.5); // i = index within `shown`
  const y = (c) => PAD.t + ((yMax - c) / (yMax - yMin)) * plotH;
  const maxV = Math.max(1, ...shown.map((k) => k.v));
  const volTop = H - PAD.b - VOL_H;
  const body = Math.max(1, Math.min(12, slot * 0.7));
  const last = candles[n - 1];
  const span = shown[shown.length - 1].t - shown[0].t;
  const tf = span < 20 * 3600 ? clock : dayTime;
  const ticks = niceTicks(yMin, yMax, 5);
  const timeTicks = [...new Set([0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (shown.length - 1))))];
  // Scoring plays inside the visible time range, placed on the candle whose period contains them.
  const step = shown.length > 1 ? shown[1].t - shown[0].t : 60;
  // Labels that would overlap the previous label are dropped (the dashed line stays).
  let lastLabel = -Infinity;
  const marks = plays
    .map((p) => ({ p, i: shown.findIndex((k) => k.t >= p.t && k.t - step < p.t) }))
    .filter(({ i }) => i >= 0)
    .map((m) => {
      const label = x(m.i) - lastLabel > 46;
      if (label) lastLabel = x(m.i);
      return { ...m, label };
    });

  const localIndex = (clientX) => {
    const rect = svgRef.current.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * W;
    return Math.max(0, Math.min(shown.length - 1, Math.floor((px - PAD.l) / slot)));
  };
  const onPointerDown = (e) => {
    drag.current = { x: e.clientX, view: viewRef.current, width: svgRef.current.getBoundingClientRect().width };
  };
  const onPointerMove = (e) => {
    if (drag.current && e.buttons !== 0) {
      const d = drag.current;
      const perCandle = (d.width * (plotW / W)) / (d.view[1] - d.view[0]);
      setView(panView(d.view, n, -(e.clientX - d.x) / perCandle));
    }
    setHover(localIndex(e.clientX));
  };
  const endDrag = () => {
    drag.current = null;
  };

  const k = hov === null ? shown[shown.length - 1] : shown[hov];
  const kAbs = a + (hov === null ? shown.length - 1 : hov);
  const prev = candles[kAbs - 1];
  const chg = prev ? k.c - prev.c : 0;
  const zoomed = b - a < n;

  return (
    <div className="candles">
      <div className="candle-bar">
        <div className="ohlc mono">
          <span className="muted">{dayTime.format(new Date(k.t * 1000))}</span> O <b>{fmt(k.o)}</b> H <b>{fmt(k.h)}</b> L <b>{fmt(k.l)}</b> C <b>{fmt(k.c)}</b>{' '}
          <span className={chg > 0 ? 'chg up' : chg < 0 ? 'chg down' : 'chg'}>
            {chg > 0 ? '+' : ''}
            {fmt(chg)}
          </span>{' '}
          <span className="muted">VOL</span> {k.v.toLocaleString()}
        </div>
        <div className="zoom mono" role="group" aria-label="Chart zoom">
          <button onClick={() => setView((v) => zoomView(v, n, 1.5, 1))} disabled={!zoomed} aria-label="Zoom out">
            −
          </button>
          <button onClick={() => setView((v) => zoomView(v, n, 0.66, 1))} disabled={b - a <= Math.min(10, n)} aria-label="Zoom in">
            +
          </button>
          <button onClick={() => setView([0, n])} disabled={!zoomed} aria-label="Show all candles">
            all
          </button>
        </div>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Price candles, ${shown.length} of ${n} shown`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={() => (endDrag(), setHover(null))}
        className={zoomed ? 'pannable' : ''}
      >
        {ticks.map((c) => (
          <g key={c}>
            <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={y(c)} y2={y(c)} />
            <text className="axis" x={W - PAD.r + 4} y={y(c) + 4}>
              {fmt(c)}
            </text>
          </g>
        ))}
        {marks.map(({ p, i, label }) => (
          <g key={p.t} className={`mark ${p.team === home ? 'home' : 'away'}`}>
            <line x1={x(i)} x2={x(i)} y1={PAD.t} y2={H - PAD.b} />
            {label && (
              <text x={x(i)} y={PAD.t - 3} textAnchor="middle">
                {p.team} {p.kind}
              </text>
            )}
          </g>
        ))}
        {shown.map((c, i) => {
          const up = c.c >= c.o;
          return (
            <g key={c.t} className={up ? 'up' : 'down'}>
              <rect className="vol" x={x(i) - body / 2} width={body} y={volTop + VOL_H * (1 - c.v / maxV)} height={(VOL_H * c.v) / maxV} />
              <line x1={x(i)} x2={x(i)} y1={y(c.h)} y2={y(c.l)} />
              <rect className={up ? 'body hollow' : 'body'} x={x(i) - body / 2} width={body} y={y(Math.max(c.o, c.c))} height={Math.max(1, Math.abs(y(c.o) - y(c.c)))} />
            </g>
          );
        })}
        {b === n && (
          <>
            <line className="last" x1={PAD.l} x2={W - PAD.r} y1={y(last.c)} y2={y(last.c)} />
            <rect className="tag" x={W - PAD.r + 1} y={y(last.c) - 8} width={PAD.r - 2} height={16} rx={3} />
            <text className="tag-text" x={W - PAD.r + 4} y={y(last.c) + 4}>
              {fmt(last.c)}
            </text>
          </>
        )}
        {hov !== null && (
          <g className="cross">
            <line x1={x(hov)} x2={x(hov)} y1={PAD.t} y2={H - PAD.b} />
            <line x1={PAD.l} x2={W - PAD.r} y1={y(k.c)} y2={y(k.c)} />
            <rect className="cross-tag" x={W - PAD.r + 1} y={y(k.c) - 8} width={PAD.r - 2} height={16} rx={3} />
            <text className="cross-text" x={W - PAD.r + 4} y={y(k.c) + 4}>
              {fmt(k.c)}
            </text>
          </g>
        )}
        {timeTicks.map((i) => (
          <text key={i} className="axis" x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === shown.length - 1 ? 'end' : 'middle'}>
            {tf.format(new Date(shown[i].t * 1000))}
          </text>
        ))}
      </svg>
      <p className="muted small mono candle-count">
        {shown.length} of {n} {res === '1h' ? 'hourly' : res === '5m' ? '5-minute' : '1-minute'} candles{zoomed ? ' · drag to pan' : ''}
      </p>
    </div>
  );
}

const fmt = (c) => (Number.isInteger(c) ? String(c) : c.toFixed(1));
