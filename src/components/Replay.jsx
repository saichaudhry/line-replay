import { useEffect, useMemo, useState } from 'react';
import { analyzeHour, homeMoneyline, impliedWinSeries, steamMoves } from '../lib/analysis.js';
import { fmtPct, fmtSigned } from '../lib/format.js';
import Scrubber from './Scrubber.jsx';
import WinChart from './WinChart.jsx';
import MarginChart from './MarginChart.jsx';
import SteamList from './SteamList.jsx';
import Pending from './Pending.jsx';

// The game page. Lives in its own file so the chart library (recharts, most of the bundle)
// is only downloaded when someone opens a game, not on the game list.
export default function Replay({ game }) {
  const last = game.timeline.length - 1;
  const [idx, setIdx] = useState(last);
  const [playing, setPlaying] = useState(false);
  const ml = homeMoneyline(game);
  const hasSpreads = game.markets.some((m) => m.type === 'spread');

  // Replay: step one hour every 120ms; restart from the beginning if already at the end.
  useEffect(() => {
    if (!playing) return undefined;
    if (idx >= last) setIdx(0);
    const id = setInterval(() => {
      setIdx((i) => {
        if (i >= last) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 120);
    return () => clearInterval(id);
  }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arrow keys step through hours.
  useEffect(() => {
    const onKey = (e) => {
      // Focused inputs/buttons already handle arrows and Space natively; handling them here too
      // would step two hours per press (slider) or toggle play twice (button).
      if (['INPUT', 'BUTTON', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(last, i + 1));
      if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [last]);

  const implied = useMemo(() => (hasSpreads ? impliedWinSeries(game) : null), [game, hasSpreads]);
  const moves = useMemo(() => (ml ? steamMoves(ml.series) : null), [ml]);
  const hour = hasSpreads ? analyzeHour(game, idx) : null;

  const mlNow = ml?.series[idx] ?? null;
  const impliedNow = implied?.ok ? implied.value[idx] : null;
  const gap = mlNow !== null && impliedNow !== null ? mlNow - impliedNow : null;
  const awayName = game.title.split(' vs ')[0];
  const homeName = game.title.split(' vs ')[1] || game.home;

  return (
    <div className="replay">
      <div className="title-row">
        <h1>
          {awayName} <span className="at">@</span> {homeName}
        </h1>
        <a href="#/" className="back mono">
          ← all games
        </a>
      </div>

      <Scrubber timeline={game.timeline} idx={idx} setIdx={setIdx} playing={playing} setPlaying={setPlaying} kickoff={game.kickoff} final={game.final} />

      <div className="stats">
        <Stat label={`${game.home} moneyline`} value={fmtPct(mlNow, 1)} />
        <Stat label="spread-implied win" value={implied?.ok ? fmtPct(impliedNow, 1) : '–'} />
        <Stat label="ML − spread gap" value={gap === null ? '–' : `${fmtSigned(gap)}¢`} warn={gap !== null && Math.abs(gap) >= 3} />
        <Stat label="implied spread" value={hour?.median?.ok && hour.median.value !== null ? `${game.home} ${fmtSigned(-hour.median.value)}` : '–'} />
      </div>

      <section className="panel">
        <h2>
          Win probability <small>solid = moneyline · dashed = implied by spread ladder · shaded = steam · click to jump</small>
        </h2>
        <WinChart game={game} ml={ml} implied={implied?.ok ? implied.value : null} moves={moves?.ok ? moves.value : null} idx={idx} setIdx={setIdx} />
        {implied && !implied.ok && <Pending error={implied.error} />}
      </section>

      <div className="grid2">
        <section className="panel">
          <h2>
            Final margin distribution <small>{game.home} − {game.away}, from the spread ladder at this hour</small>
          </h2>
          {!hasSpreads ? <p className="empty small">Kalshi has no spread markets for this game.</p> : hour.pmf.ok ? <MarginChart pmf={hour.pmf.value} home={game.home} away={game.away} /> : <Pending error={hour.pmf.error} />}
        </section>
        <section className="panel">
          <h2>
            Steam <small>{game.home} moneyline moves of 4¢+ within 3h · click to jump</small>
          </h2>
          {!ml ? <p className="empty small">No moneyline market.</p> : moves.ok ? <SteamList moves={moves.value} timeline={game.timeline} team={game.home} setIdx={setIdx} /> : <Pending error={moves.error} />}
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, warn }) {
  return (
    <div className={`stat ${warn ? 'warn' : ''}`}>
      <small>{label}</small>
      <strong className="mono">{value}</strong>
    </div>
  );
}
