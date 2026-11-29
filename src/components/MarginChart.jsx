import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts';
import { bucketLabel, fmtPct } from '../lib/format.js';

/** The spread ladder at one hour as a distribution over final margin (home − away). */
export default function MarginChart({ pmf, home, away }) {
  const data = pmf.map((b) => ({ label: bucketLabel(b), pct: b.p * 100, homeWins: b.lo >= 0 }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 24, left: -16 }}>
        <XAxis dataKey="label" stroke="var(--muted)" fontSize={10} angle={-40} textAnchor="end" interval={0} height={50} />
        <YAxis tickFormatter={(v) => `${v}%`} stroke="var(--muted)" fontSize={11} />
        <Tooltip formatter={(v) => [fmtPct(v, 1), 'probability']} labelFormatter={(l) => `${home} margin ${l}`} contentStyle={{ background: 'var(--panel)', border: '1px solid var(--line)' }} />
        <Bar dataKey="pct" isAnimationActive={false}>
          {data.map((d) => (
            <Cell key={d.label} fill={d.homeWins ? 'var(--accent)' : 'var(--away)'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
