import { useState } from 'react';

// Candlestick chart in plain SVG: price candles, volume bars, last-price line and a hover/tap
// crosshair with an OHLC readout. Prices are cents (= implied %). Drafted by Claude.

const W = 600;
const H = 280;
const PAD = { l: 8, r: 44, t: 10, b: 22 };
const VOL_H = 36;
const timeFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });

export default function CandleChart({ candles }) {
  const [hover, setHover] = useState(null);
  if (!candles.length) return <p className="empty small">No trades or quotes in this window.</p>;

  const lo = Math.min(...candles.map((k) => k.l));
  const hi = Math.max(...candles.map((k) => k.h));
  const pad = Math.max(1, (hi - lo) * 0.08);
  const [yMin, yMax] = hi - lo < 4 ? [(hi + lo) / 2 - 2 - pad, (hi + lo) / 2 + 2 + pad] : [lo - pad, hi + pad];
  const plotH = H - PAD.t - PAD.b - VOL_H;
  const plotW = W - PAD.l - PAD.r;
  const slot = plotW / candles.length;
  const x = (i) => PAD.l + slot * (i + 0.5);
  const y = (c) => PAD.t + ((yMax - c) / (yMax - yMin)) * plotH;
  const maxV = Math.max(1, ...candles.map((k) => k.v));
  const volTop = H - PAD.b - VOL_H;
  const body = Math.max(1, Math.min(10, slot * 0.7));
  const last = candles[candles.length - 1];
  const ticks = [0, 1, 2, 3].map((n) => yMin + ((yMax - yMin) * (n + 0.5)) / 4);
  const timeTicks = [0, Math.floor(candles.length / 2), candles.length - 1];

  const pick = (clientX, rect) => {
    const px = ((clientX - rect.left) / rect.width) * W;
    setHover(Math.max(0, Math.min(candles.length - 1, Math.floor((px - PAD.l) / slot))));
  };
  const k = hover === null ? last : candles[hover];
  const prev = hover === null ? candles[candles.length - 2] : candles[hover - 1];
  const chg = prev ? k.c - prev.c : 0;

  return (
    <div className="candles">
      <div className="ohlc mono">
        <span>{timeFmt.format(new Date(k.t * 1000))}</span> O {fmt(k.o)} H {fmt(k.h)} L {fmt(k.l)} C {fmt(k.c)}{' '}
        <span className={chg > 0 ? 'chg up' : chg < 0 ? 'chg down' : ''}>
          {chg > 0 ? '+' : ''}
          {fmt(chg)}
        </span>{' '}
        VOL {k.v.toLocaleString()}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Price candles"
        onMouseMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
        onMouseLeave={() => setHover(null)}
        onTouchMove={(e) => pick(e.touches[0].clientX, e.currentTarget.getBoundingClientRect())}
      >
        {ticks.map((c) => (
          <g key={c}>
            <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={y(c)} y2={y(c)} />
            <text className="axis" x={W - PAD.r + 4} y={y(c) + 4}>
              {fmt(c)}
            </text>
          </g>
        ))}
        {candles.map((c, i) => {
          const up = c.c >= c.o;
          return (
            <g key={c.t} className={up ? 'up' : 'down'}>
              <line x1={x(i)} x2={x(i)} y1={y(c.h)} y2={y(c.l)} />
              <rect x={x(i) - body / 2} width={body} y={y(Math.max(c.o, c.c))} height={Math.max(1, Math.abs(y(c.o) - y(c.c)))} />
              <rect className="vol" x={x(i) - body / 2} width={body} y={volTop + VOL_H * (1 - c.v / maxV)} height={(VOL_H * c.v) / maxV} />
            </g>
          );
        })}
        <line className="last" x1={PAD.l} x2={W - PAD.r} y1={y(last.c)} y2={y(last.c)} />
        <rect className="tag" x={W - PAD.r + 1} y={y(last.c) - 8} width={PAD.r - 2} height={16} rx={3} />
        <text className="tag-text" x={W - PAD.r + 4} y={y(last.c) + 4}>
          {fmt(last.c)}
        </text>
        {hover !== null && (
          <g className="cross">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} />
            <line x1={PAD.l} x2={W - PAD.r} y1={y(candles[hover].c)} y2={y(candles[hover].c)} />
          </g>
        )}
        {timeTicks.map((i) => (
          <text key={i} className="axis" x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === candles.length - 1 ? 'end' : 'middle'}>
            {timeFmt.format(new Date(candles[i].t * 1000))}
          </text>
        ))}
      </svg>
    </div>
  );
}

const fmt = (c) => (Number.isInteger(c) ? String(c) : c.toFixed(1));
