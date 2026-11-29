import { fmtHour } from '../lib/format.js';

export default function Scrubber({ timeline, idx, setIdx, playing, setPlaying, kickoff, final }) {
  const last = timeline.length - 1;
  const ts = timeline[idx];
  const status = kickoff && ts > kickoff ? 'after est. kickoff' : kickoff ? `${Math.round((kickoff - ts) / 3600)}h before est. kickoff` : '';
  return (
    <div className="scrubber">
      <button className="play" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause replay' : 'Play replay'}>
        {playing ? '❚❚' : '▶'}
      </button>
      <input
        type="range"
        min={0}
        max={last}
        value={idx}
        onChange={(e) => {
          setPlaying(false);
          setIdx(Number(e.target.value));
        }}
        aria-label="Replay hour"
      />
      <div className="when mono">
        <strong>{fmtHour(ts)}</strong>
        <small>{idx === last ? (final ? 'final' : 'live') : status}</small>
      </div>
    </div>
  );
}
