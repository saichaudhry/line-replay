import { fmtHour } from '../lib/format.js';

export default function Scrubber({ timeline, idx, setIdx, playing, setPlaying, kickoff, kickoffExact = false, final, from = 0, to = timeline.length - 1, score = null }) {
  const last = timeline.length - 1;
  const ts = timeline[idx];
  const status = kickoff ? relativeToKickoff(ts - kickoff, kickoffExact ? '' : 'est. ') : '';
  return (
    <div className="scrubber">
      <button className="play" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause replay' : 'Play replay'}>
        {playing ? '❚❚' : '▶'}
      </button>
      <input
        type="range"
        min={from}
        max={to}
        value={idx}
        onChange={(e) => {
          setPlaying(false);
          setIdx(Number(e.target.value));
        }}
        aria-label="Replay hour"
      />
      <div className="when mono">
        <strong>{fmtHour(ts)}</strong>
        {score && <span className="score-now">{score}</span>}
        <small>{idx === last ? (final ? 'final' : 'live') : status}</small>
      </div>
    </div>
  );
}

/** "2h 15m before est. kickoff" / "est. 1h 05m into game" / "3d before est. kickoff". */
function relativeToKickoff(seconds, est) {
  const abs = Math.abs(seconds);
  const d = Math.floor(abs / 86400);
  const h = Math.floor((abs % 86400) / 3600);
  const m = Math.round((abs % 3600) / 60);
  const dur = d >= 1 ? `${d}d ${h}h` : h >= 1 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
  if (seconds < 0) return `${dur} before ${est}kickoff`;
  return abs <= 4.5 * 3600 ? `${est}${dur} into game` : 'after the game';
}
