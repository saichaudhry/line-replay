import { useEffect, useRef, useState } from 'react';

// A real histogram for a pmf whose buckets have different widths (built by Claude).
// Each bar spans its true range on a points axis, and its HEIGHT is probability PER POINT
// (p / width). A 2-point bucket holding 4% then reads the same as two 1-point buckets at 2%.
// Equal-width bars would make wide buckets look more likely than they are. The open-ended tails
// can't be drawn at a finite width, so they're printed as numbers at the edges instead.

const H = 230;
const PAD = { l: 34, r: 10, t: 14, b: 26 };

/**
 * @param {{lo:number, hi:number, p:number}[]} pmf   from marginPmf
 * @param {number|null} median                      vertical marker (implied spread / total)
 * @param {number|null} split    bars with lo >= split use colorB (e.g. 0: home-win side); null = one colour
 * @param {(x:number)=>string} fmtX                 axis / readout label for a point value
 * @param {number} tickStep                         axis tick spacing in points
 */
export default function Histogram({ pmf, median, split = null, fmtX = (x) => String(x), tickStep = 7, medianLabel = 'median', fmtMedian = (v) => v.toFixed(1), actual = null, actualLabel = '' }) {
  const [hover, setHover] = useState(null);
  // Draw at the container's real pixel width (not a scaled viewBox), so axis text stays
  // legible on a phone instead of shrinking with the whole picture.
  const wrap = useRef(null);
  const [W, setW] = useState(600);
  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(280, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const finite = pmf.filter((b) => Number.isFinite(b.lo) && Number.isFinite(b.hi));
  const left = pmf.find((b) => b.lo === -Infinity);
  const right = pmf.find((b) => b.hi === Infinity);
  if (!finite.length)
    return (
      <div className="hist" ref={wrap}>
        <p className="empty small">Not enough quoted strikes at this hour to draw a distribution.</p>
      </div>
    );

  // Widen the axis if needed so the actual result is always visible (e.g. a blowout past the ladder).
  const x0 = Math.min(finite[0].lo - 1, actual !== null ? actual - 2 : Infinity);
  const x1 = Math.max(finite.at(-1).hi + 1, actual !== null ? actual + 2 : -Infinity);
  const density = (b) => b.p / (b.hi - b.lo);
  const yMax = Math.max(...finite.map(density), 0.01) * 1.12;
  const sx = (x) => PAD.l + ((x - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const sy = (y) => H - PAD.b - (y / yMax) * (H - PAD.t - PAD.b);

  const step = W < 420 ? tickStep * 2 : tickStep; // fewer labels when narrow
  const ticks = [];
  for (let t = Math.ceil(x0 / step) * step; t <= x1; t += step) ticks.push(t);
  const yTicks = [0, yMax / 2.24, yMax / 1.12].map((v) => Math.round(v * 1000) / 1000);

  const pct = (p) => `${(p * 100).toFixed(1)}%`;
  const rangeLabel = (b) => {
    const a = Math.ceil(b.lo);
    const z = Math.floor(b.hi);
    return a === z ? fmtX(a) : `${fmtX(a)} to ${fmtX(z)}`;
  };
  const shown = hover ?? null;

  return (
    <div className="hist" ref={wrap}>
      <div className="hist-readout mono">
        <span>{left ? `≤ ${fmtX(Math.floor(left.hi))}: ${pct(left.p)}` : ''}</span>
        <strong>{shown ? `${rangeLabel(shown)}: ${pct(shown.p)}${shown.hi - shown.lo > 1 ? ` (${pct(density(shown))}/pt)` : ''}` : 'hover or tap a bar'}</strong>
        <span>{right ? `≥ ${fmtX(Math.ceil(right.lo))}: ${pct(right.p)}` : ''}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Probability distribution" onMouseLeave={() => setHover(null)}>
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} stroke="var(--grid)" />
            <text x={PAD.l - 6} y={sy(v) + 3} textAnchor="end" className="axis">
              {(v * 100).toFixed(1)}
            </text>
          </g>
        ))}
        {finite.map((b) => (
          <rect
            key={b.lo}
            x={sx(b.lo) + 0.75}
            width={Math.max(sx(b.hi) - sx(b.lo) - 1.5, 1)}
            y={sy(density(b))}
            height={Math.max(sy(0) - sy(density(b)), 0)}
            fill={split !== null && b.lo >= split ? 'var(--accent)' : split !== null ? 'var(--away)' : 'var(--accent)'}
            opacity={shown && shown !== b ? 0.45 : 1}
            onMouseEnter={() => setHover(b)}
            onClick={() => setHover(b)}
          />
        ))}
        {ticks.map((t) => (
          <text key={t} x={sx(t)} y={H - 8} textAnchor="middle" className="axis">
            {fmtX(t)}
          </text>
        ))}
        {split !== null && split > x0 && split < x1 && <line x1={sx(split)} x2={sx(split)} y1={PAD.t} y2={sy(0)} stroke="var(--muted)" strokeDasharray="2 3" />}
        {median !== null && median > x0 && median < x1 && (
          <g>
            <line x1={sx(median)} x2={sx(median)} y1={PAD.t - 4} y2={sy(0)} stroke="var(--text)" strokeWidth="1.5" strokeDasharray="5 3" />
            <text x={sx(median) + 4} y={PAD.t + 6} className="axis strong">
              {medianLabel} {fmtMedian(median)}
            </text>
          </g>
        )}
        {actual !== null && (
          <g>
            <line x1={sx(actual)} x2={sx(actual)} y1={PAD.t + 10} y2={sy(0)} stroke="var(--warn)" strokeWidth="2" />
            <text x={sx(actual) + (sx(actual) > W - 90 ? -4 : 4)} y={PAD.t + 20} textAnchor={sx(actual) > W - 90 ? 'end' : 'start'} className="axis actual">
              {actualLabel}
            </text>
          </g>
        )}
        <text x={4} y={PAD.t - 2} className="axis">% / pt</text>
      </svg>
    </div>
  );
}
