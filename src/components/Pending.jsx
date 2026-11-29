/** Shown in place of a panel whose analysis function threw (e.g. not written yet). */
export default function Pending({ error }) {
  return (
    <div className="pending" role="status">
      <span className="mono">waiting on analysis</span>
      <small>{error}</small>
    </div>
  );
}
