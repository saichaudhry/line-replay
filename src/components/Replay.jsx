import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchGame } from '../api.js';
import { analyzeHour, analyzeTotals, homeMoneyline, impliedWinSeries, scoreAt, steamMoves } from '../lib/analysis.js';
import { fmtPct, fmtSigned } from '../lib/format.js';
import Scrubber from './Scrubber.jsx';
import WinChart from './WinChart.jsx';
import Histogram from './Histogram.jsx';
import SteamList from './SteamList.jsx';
import Pending from './Pending.jsx';
import PriceBoard from './PriceBoard.jsx';
import Logo from './Logo.jsx';
import Props from './Props.jsx';
import MainLines from './MainLines.jsx';
import MarketDrawer from './MarketDrawer.jsx';
import ScoringPlays from './ScoringPlays.jsx';

// The game page. Lives in its own file so the chart library (recharts, most of the bundle)
// is only downloaded when someone opens a game, not on the game list.

const HOUR = 3600;
const GAME_DAY_LEAD = 2 * HOUR; // the backend's game-day detail starts 2h before kickoff

/** Index window [from, to] for a zoom choice on the HOURLY data. Game day uses its own dataset. */
export function zoomWindow(timeline, zoom) {
  const last = timeline.length - 1;
  if (zoom === '48h') return [Math.max(0, last - 48), last];
  return [0, last];
}

// Steam settings per resolution: hourly data looks for 4¢ in 3 hours; game-day data looks for
// 10¢ in 30 minutes, since in-game prices move much faster (at 8¢, minute data flagged nearly the
// whole game). Sai's steam() counts its window in timeline STEPS, so 30 min / step (1 min -> 30).
function steamConfig(game) {
  if (game.detail !== 'game') return { windowHours: 3, minCents: 4, label: '4¢+ within 3h' };
  return { windowHours: Math.round(1800 / (game.step || 60)), minCents: 10, label: '10¢+ within 30 min' };
}

const ZOOMS = [
  ['week', 'Week'],
  ['48h', '48h'],
  ['game', 'Game day'],
];

export default function Replay({ game: week }) {
  const gameDayReady = Boolean(week.kickoff && Date.now() / 1000 >= week.kickoff - GAME_DAY_LEAD);
  // Finished and in-progress games open on the game itself; upcoming games on the week.
  const started = Boolean(week.kickoff && Date.now() / 1000 >= week.kickoff);
  const [zoom, setZoom] = useState((week.final || (started && week.state === 'in')) && gameDayReady ? 'game' : 'week');
  const [fine, setFine] = useState({ status: 'idle' });

  // Game day = a separate, finer dataset (5-minute steps). Fetched once, on first use.
  useEffect(() => {
    if (zoom !== 'game' || fine.status !== 'idle') return;
    setFine({ status: 'loading' });
    fetchGame(week.event, 'game')
      .then((data) => setFine({ status: 'ok', data }))
      .catch((err) => setFine({ status: 'error', error: err.message }));
  }, [zoom, fine.status, week.event]);

  const zoomControl = (
    <Segmented
      value={zoom}
      onChange={setZoom}
      options={ZOOMS.map(([v, l]) => [v, l, v === 'game' && !gameDayReady ? 'Available from 2h before kickoff' : null])}
      label="Zoom"
    />
  );

  // Market detail drawer: any clicked line. Its chart ends at the game's end for finished games.
  const [market, setMarket] = useState(null);
  const closeMarket = useCallback(() => setMarket(null), []);
  // Started games pin the drawer's 1M/5M candles to the game: 10 min before kickoff to the final
  // (finished) or now (live, so no end). Rounded and memoized so the request URL is stable and cacheable.
  const range = useMemo(() => {
    if (!started) return {};
    const start = Math.floor((week.kickoff - 600) / 60) * 60;
    return week.final ? { start, end: week.kickoff + 5 * HOUR } : { start };
  }, [started, week.kickoff, week.final]);
  const plays = fine.status === 'ok' ? fine.data.plays || [] : [];
  // Props sit outside the zoomable body so switching zoom doesn't refetch them.
  const props = (
    <>
      <Props event={week.event} onOpen={setMarket} />
      {market && <MarketDrawer key={market.ticker} market={market} range={range} plays={plays} home={week.home} onClose={closeMarket} />}
    </>
  );
  if (zoom === 'game' && fine.status !== 'ok') {
    return (
      <>
      <div className="replay">
        <Title game={week} />
        <div className="panel-head">{zoomControl}</div>
        {fine.status === 'error' ? (
          <div className="error" role="alert">
            Couldn't load game-day detail: {fine.error}{' '}
            <button className="link" onClick={() => setFine({ status: 'idle' })}>
              Try again
            </button>
          </div>
        ) : (
          <p className="loading mono">loading minute-by-minute prices…</p>
        )}
      </div>
      {props}
      </>
    );
  }
  const game = zoom === 'game' ? fine.data : week;
  // key: switching dataset remounts the body, so the selected step resets cleanly.
  return (
    <>
      <ReplayBody key={zoom === 'game' ? 'game' : 'week'} game={game} zoom={zoom} setZoom={setZoom} zoomControl={zoomControl} onOpen={setMarket} />
      {props}
    </>
  );
}

function Title({ game }) {
  const awayName = game.title.split(' vs ')[0];
  const homeName = game.title.split(' vs ')[1] || game.home;
  const sc = game.score;
  return (
    <div className="title-row">
      <h1>
        <Logo code={game.away} size={30} /> {awayName} <span className="at">@</span> <Logo code={game.home} size={30} /> {homeName}
        {sc ? (
          <span className="final-tag mono">
            {game.away} {sc.away} – {sc.home} {game.home}
            {sc.completed ? ' · final' : ' · live'}
          </span>
        ) : (
          game.final && <span className="final-tag mono">final</span>
        )}
      </h1>
      <a href="#/" className="back mono">
        ← all games
      </a>
    </div>
  );
}

function ReplayBody({ game, zoom, setZoom, zoomControl, onOpen }) {
  const last = game.timeline.length - 1;
  // A finished game's last minute is all settled prices (99¢/1¢), so its game day opens at kickoff:
  // the whole game is on the chart and Play runs it from the start. Everything else opens on "now".
  const [idx, setIdx] = useState(() => (game.detail === 'game' && game.final && game.kickoff ? Math.max(0, game.timeline.findIndex((t) => t >= game.kickoff)) : last));
  const [playing, setPlaying] = useState(false);
  const [dist, setDist] = useState('margin');
  const [from, to] = zoomWindow(game.timeline, zoom);
  const steamCfg = useMemo(() => steamConfig(game), [game]);

  const ml = homeMoneyline(game);
  const hasSpreads = game.markets.some((m) => m.type === 'spread');
  const hasTotals = game.markets.some((m) => m.type === 'total');

  // Keep the selected hour inside the zoom window when the window changes.
  useEffect(() => {
    setIdx((i) => Math.min(Math.max(i, from), to));
  }, [from, to]);

  // Replay: step one hour every 120ms (slower when zoomed in); restart from the window start if at the end.
  useEffect(() => {
    if (!playing) return undefined;
    if (idx >= to) setIdx(from);
    const id = setInterval(
      () =>
        setIdx((i) => {
          if (i >= to) {
            setPlaying(false);
            return i;
          }
          return i + 1;
        }),
      to - from > 60 ? 120 : 300,
    );
    return () => clearInterval(id);
  }, [playing, from, to]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arrow keys step through hours; Space plays/pauses.
  useEffect(() => {
    const onKey = (e) => {
      // Focused inputs/buttons already handle arrows and Space natively; handling them here too
      // would step two hours per press (slider) or toggle play twice (button).
      // Links too: Space on a focused link would otherwise be swallowed (REVIEW.md F8).
      if (['INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'A'].includes(e.target.tagName)) return;
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(from, i - 1));
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(to, i + 1));
      if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [from, to]);

  const implied = useMemo(() => (hasSpreads ? impliedWinSeries(game) : null), [game, hasSpreads]);
  const moves = useMemo(() => (ml ? steamMoves(ml.series, steamCfg) : null), [ml, steamCfg]);
  const hour = hasSpreads ? analyzeHour(game, idx) : null;
  const totals = hasTotals ? analyzeTotals(game, idx) : null;

  const mlNow = ml?.series[idx] ?? null;
  const impliedNow = implied?.ok ? implied.value[idx] : null;
  const gap = mlNow !== null && impliedNow !== null ? mlNow - impliedNow : null;
  const spreadNow = hour?.median?.ok ? hour.median.value : null;
  const totalNow = totals?.median?.ok ? totals.median.value : null;
  const signed = (x) => (x > 0 ? `+${x}` : `${x}`);
  // Game day: the score at the selected minute, from ESPN's scoring plays.
  const plays = game.plays || [];
  const tNow = game.timeline[idx];
  const sc = plays.length && tNow >= game.kickoff ? scoreAt(plays, tNow) : null;
  const scoreLine = plays.length && tNow >= game.kickoff ? `${game.away} ${sc ? sc.away : 0} – ${sc ? sc.home : 0} ${game.home}` : null;
  // What actually happened (finished games with an ESPN score), drawn on the histograms.
  const done = game.score?.completed && game.score.home !== null && game.score.away !== null;
  const actualMargin = done ? game.score.home - game.score.away : null;
  const actualTotal = done ? game.score.home + game.score.away : null;

  return (
    <div className="replay">
      <Title game={game} />

      <Scrubber timeline={game.timeline} idx={idx} setIdx={setIdx} playing={playing} setPlaying={setPlaying} kickoff={game.kickoff} kickoffExact={game.kickoffSource === 'espn'} final={game.final} from={from} to={to} score={scoreLine} />

      <MainLines game={game} idx={idx} onOpen={onOpen} />

      <div className="stats">
        <Stat label={`${game.home} moneyline`} value={fmtPct(mlNow, 1)} />
        <Stat label="spread-implied win" value={implied?.ok ? fmtPct(impliedNow, 1) : '–'} />
        <Stat label="ML − spread gap" value={gap === null ? '–' : `${fmtSigned(gap)}¢`} warn={gap !== null && Math.abs(gap) >= 3} title="Moneyline minus the win % implied by the spread ladder. 3¢+ means the two markets disagree." />
        <Stat label="implied spread" value={spreadNow === null ? '–' : `${game.home} ${fmtSigned(-spreadNow)}`} />
        <Stat label="implied total" value={totalNow === null ? '–' : totalNow.toFixed(1)} />
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>
            Win probability{' '}
            <small>
              {game.detail === 'game' ? 'minute by minute, kickoff to final · ' : ''}solid = moneyline · dashed = implied by spread ladder · shaded = steam · click to jump
              {plays.length ? ' · dots = scoring plays' : ''}
            </small>
          </h2>
          {zoomControl}
        </div>
        <WinChart game={game} ml={ml} implied={implied?.ok ? implied.value : null} moves={moves?.ok ? moves.value : null} idx={idx} setIdx={setIdx} from={from} to={to} plays={plays} />
        {ml && plays.length > 0 && <ScoringPlays game={game} series={ml.series} idx={idx} setIdx={(i) => (setPlaying(false), setIdx(i))} />}
        {implied && !implied.ok && <Pending error={implied.error} />}
      </section>

      <div className="grid2">
        <section className="panel">
          <div className="panel-head">
            <h2>
              {dist === 'margin' ? 'Final margin' : 'Total points'} distribution{' '}
              <small>{dist === 'margin' ? `${game.home} − ${game.away}, from the spread ladder at this hour` : 'combined score, from the totals ladder at this hour'}</small>
            </h2>
            <Segmented
              value={dist}
              onChange={setDist}
              options={[
                ['margin', 'Margin', hasSpreads ? null : 'No spread markets'],
                ['total', 'Total', hasTotals ? null : 'No total markets'],
              ]}
              label="Distribution"
            />
          </div>
          {dist === 'margin' ? (
            !hasSpreads ? (
              <p className="empty small">Kalshi has no spread markets for this game.</p>
            ) : hour.pmf.ok ? (
              <Histogram pmf={hour.pmf.value} median={spreadNow} split={0} fmtX={signed} tickStep={7} medianLabel={`${game.home}`} fmtMedian={(v) => fmtSigned(-v)} actual={actualMargin} actualLabel={actualMargin === null ? '' : `final ${signed(actualMargin)}`} />
            ) : (
              <Pending error={hour.pmf.error} />
            )
          ) : !hasTotals ? (
            <p className="empty small">Kalshi has no total markets for this game.</p>
          ) : totals.pmf.ok ? (
            <Histogram pmf={totals.pmf.value} median={totalNow} tickStep={7} medianLabel="total" actual={actualTotal} actualLabel={actualTotal === null ? '' : `final ${actualTotal}`} />
          ) : (
            <Pending error={totals.pmf.error} />
          )}
        </section>
        <section className="panel">
          <h2>
            Steam <small>{game.home} moneyline moves of {steamCfg.label} · click to jump</small>
          </h2>
          {!ml ? (
            <p className="empty small">No moneyline market.</p>
          ) : moves.ok ? (
            <SteamList
              moves={moves.value}
              timeline={game.timeline}
              team={game.home}
              kickoff={game.kickoff}
              setIdx={(i) => {
                if (i < from || i > to) {
                  setZoom('week'); // only possible from 48h; week covers every hour
                  return;
                }
                setIdx(i);
              }}
            />
          ) : (
            <Pending error={moves.error} />
          )}
        </section>
      </div>

      <section className="panel">
        <h2>
          Prices <small>every Kalshi line at this {game.detail === 'game' ? 'moment' : 'hour'}, in cents and American odds · highlighted = closest to 50¢ · click any line for its candles</small>
        </h2>
        <PriceBoard game={game} idx={idx} onOpen={onOpen} />
      </section>
    </div>
  );
}

function Stat({ label, value, warn, title }) {
  return (
    <div className={`stat ${warn ? 'warn' : ''}`} title={title}>
      <small>{label}</small>
      <strong className="mono">{value}</strong>
    </div>
  );
}

/** Small segmented control. options: [value, label, disabledReason|null][] */
function Segmented({ value, onChange, options, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, l, disabled]) => (
        <button key={v} className={v === value ? 'on' : ''} aria-pressed={v === value} disabled={Boolean(disabled)} title={disabled || undefined} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}
