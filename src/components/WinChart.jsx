import { ResponsiveContainer, ComposedChart, Area, Line, XAxis, YAxis, Tooltip, ReferenceLine, ReferenceArea, ReferenceDot, CartesianGrid } from 'recharts';
import { fmtHour, fmtPct } from '../lib/format.js';
import { idxAt, scoreAt } from '../lib/analysis.js';

/**
 * Home win % over time: moneyline (solid) vs spread-ladder-implied (dashed), steam shaded.
 * The area between the moneyline and 50% is filled in the favoured team's colour, so who is ahead
 * in the market reads at a glance. On game day, ESPN scoring plays sit on the line as dots.
 */
export default function WinChart({ game, ml, implied, moves, idx, setIdx, from = 0, to = game.timeline.length - 1, plays = [] }) {
  // Rows keep their absolute hour index `i`, so the marker, steam shading and clicks line up
  // with the scrubber no matter which zoom window is showing.
  const rows = game.timeline.map((t, i) => {
    const v = ml?.series[i] ?? null;
    return { i, t, ml: v, implied: implied?.[i] ?? null, up: v === null ? null : Math.max(v, 50), down: v === null ? null : Math.min(v, 50) };
  });
  const data = rows.slice(from, to + 1);
  const kickoffIdx = game.kickoff ? game.timeline.findIndex((t) => t >= game.kickoff) : -1;
  const { home, away } = game;
  const dots = plays.map((p) => ({ p, i: idxAt(game.timeline, p.t) })).filter(({ i }) => i >= from && i <= to && rows[i]?.ml !== null);
  // Y axis reads as "who is favoured": 75 -> "HOU 75", 25 -> "BAL 75".
  const yTick = (v) => (v === 50 ? '50' : v > 50 ? `${home} ${v}` : `${away} ${100 - v}`);

  return (
    <>
      <div className="win-legend mono small">
        <span className="home">▲ {home} favoured</span>
        <span className="away">▼ {away} favoured</span>
        {plays.length > 0 && <span className="muted">● scoring play</span>}
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart data={data} margin={{ top: 14, right: 12, bottom: 0, left: 0 }} onClick={(e) => e && e.activeLabel !== undefined && setIdx(Number(e.activeLabel))}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="i" type="number" domain={[from, to]} allowDataOverflow tickFormatter={(i) => (rows[i] ? fmtHour(rows[i].t) : '')} minTickGap={60} stroke="var(--muted)" fontSize={11} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={yTick} stroke="var(--muted)" fontSize={11} width={66} />
          <Tooltip content={<WinTip rows={rows} game={game} plays={plays} />} />
          {(moves || []).filter((m) => m.end >= from && m.start <= to).map((m) => (
            <ReferenceArea key={`${m.start}-${m.end}`} x1={Math.max(m.start, from)} x2={Math.min(m.end, to)} fill={m.change > 0 ? 'var(--up)' : 'var(--down)'} fillOpacity={0.08} />
          ))}
          <Area dataKey="up" baseValue={50} stroke="none" fill="var(--accent)" fillOpacity={0.22} isAnimationActive={false} connectNulls />
          <Area dataKey="down" baseValue={50} stroke="none" fill="var(--away)" fillOpacity={0.25} isAnimationActive={false} connectNulls />
          <ReferenceLine y={50} stroke="var(--muted)" strokeOpacity={0.5} />
          {kickoffIdx >= from && kickoffIdx <= to && <ReferenceLine x={kickoffIdx} stroke="var(--muted)" strokeDasharray="2 4" label={{ value: game.kickoffSource === 'espn' ? 'kickoff' : 'est. kickoff', fill: 'var(--muted)', fontSize: 11, position: 'insideTopRight' }} />}
          <ReferenceLine x={idx} stroke="var(--warn)" />
          <Line dataKey="ml" stroke="var(--text)" dot={false} strokeWidth={2} isAnimationActive={false} connectNulls />
          <Line dataKey="implied" stroke="var(--muted)" strokeDasharray="4 3" dot={false} strokeWidth={1.25} isAnimationActive={false} connectNulls />
          {dots.map(({ p, i }) => (
            <ReferenceDot
              key={p.t}
              x={i}
              y={rows[i].ml}
              r={5}
              fill={p.team === home ? 'var(--accent)' : 'var(--away)'}
              stroke="var(--bg)"
              strokeWidth={1.5}
              label={{ value: p.kind, position: rows[i].ml > 85 ? 'bottom' : 'top', fill: 'var(--text)', fontSize: 9, fontFamily: 'var(--mono)' }}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    </>
  );
}

function WinTip({ active, label, rows, game, plays }) {
  const r = rows[label];
  if (!active || !r) return null;
  const sc = scoreAt(plays, r.t);
  return (
    <div className="win-tip mono">
      <div className="muted">{fmtHour(r.t)}</div>
      {r.ml !== null && (
        <div>
          <b className="home">{game.home} {fmtPct(r.ml, 1)}</b> · <b className="away">{game.away} {fmtPct(100 - r.ml, 1)}</b>
        </div>
      )}
      {r.implied !== null && <div className="muted">spread-implied {game.home} {fmtPct(r.implied, 1)}</div>}
      {plays.length > 0 && r.t >= game.kickoff && (
        <div>
          {game.away} {sc ? sc.away : 0} – {sc ? sc.home : 0} {game.home}
          {sc ? ` · after Q${sc.period} ${sc.team} ${sc.kind}` : ''}
        </div>
      )}
    </div>
  );
}
