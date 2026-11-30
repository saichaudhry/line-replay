import { ResponsiveContainer, ComposedChart, Line, XAxis, YAxis, Tooltip, ReferenceLine, ReferenceArea, CartesianGrid } from 'recharts';
import { fmtHour, fmtPct } from '../lib/format.js';

/** Home win % over time: moneyline (solid) vs spread-ladder-implied (dashed), steam shaded. */
export default function WinChart({ game, ml, implied, moves, idx, setIdx, from = 0, to = game.timeline.length - 1 }) {
  // Rows keep their absolute hour index `i`, so the marker, steam shading and clicks line up
  // with the scrubber no matter which zoom window is showing.
  const rows = game.timeline.map((t, i) => ({ i, t, ml: ml?.series[i] ?? null, implied: implied?.[i] ?? null }));
  const data = rows.slice(from, to + 1);
  const kickoffIdx = game.kickoff ? game.timeline.findIndex((t) => t >= game.kickoff) : -1;
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }} onClick={(e) => e && e.activeLabel !== undefined && setIdx(Number(e.activeLabel))}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey="i" type="number" domain={[from, to]} allowDataOverflow tickFormatter={(i) => (rows[i] ? fmtHour(rows[i].t) : '')} minTickGap={60} stroke="var(--muted)" fontSize={11} />
        <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} stroke="var(--muted)" fontSize={11} />
        <Tooltip
          labelFormatter={(i) => (rows[i] ? fmtHour(rows[i].t) : '')}
          formatter={(v, name) => [fmtPct(v, 1), name === 'ml' ? `${game.home} moneyline` : 'spread-implied']}
          contentStyle={{ background: 'var(--panel)', border: '1px solid var(--line)' }}
        />
        {(moves || []).filter((m) => m.end >= from && m.start <= to).map((m) => (
          <ReferenceArea key={`${m.start}-${m.end}`} x1={Math.max(m.start, from)} x2={Math.min(m.end, to)} fill={m.change > 0 ? 'var(--up)' : 'var(--down)'} fillOpacity={0.15} />
        ))}
        <ReferenceLine y={50} stroke="var(--line)" />
        {kickoffIdx >= from && kickoffIdx <= to && <ReferenceLine x={kickoffIdx} stroke="var(--muted)" strokeDasharray="2 4" label={{ value: game.kickoffSource === 'espn' ? 'kickoff' : 'est. kickoff', fill: 'var(--muted)', fontSize: 11, position: 'insideTopRight' }} />}
        <ReferenceLine x={idx} stroke="var(--accent)" />
        <Line dataKey="ml" stroke="var(--accent)" dot={false} strokeWidth={2} isAnimationActive={false} connectNulls />
        <Line dataKey="implied" stroke="var(--text)" strokeDasharray="4 3" dot={false} strokeWidth={1.25} isAnimationActive={false} connectNulls />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
