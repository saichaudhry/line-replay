// NFL-week grouping for the Past tab (drafted by Claude). An NFL week runs Tuesday through
// Monday (Thursday night, Sunday, Monday night). Dates are taken in US Eastern time, so a
// Monday-night kickoff (Tuesday 01:15 UTC) still belongs to that Monday's week for every viewer.

const DAY = 86400000;
const etParts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' });
const WEEKDAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** The Eastern-time calendar date of an instant, as a UTC-midnight timestamp (for day arithmetic). */
function etDay(ms) {
  const p = Object.fromEntries(etParts.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { day: Date.UTC(+p.year, +p.month - 1, +p.day), weekday: WEEKDAY[p.weekday] };
}

/** UTC-midnight timestamp of the Tuesday that starts the NFL week containing `ms`. */
export function weekStart(ms) {
  const { day, weekday } = etDay(ms);
  return day - ((weekday - 2 + 7) % 7) * DAY;
}

/** How many NFL weeks before `nowMs` the instant `ms` falls in (0 = this week). */
export function weeksAgo(ms, nowMs) {
  return Math.round((weekStart(nowMs) - weekStart(ms)) / (7 * DAY));
}

const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** "Nov 24 – 30" style range for the week `n` weeks before now. */
export function weekRange(n, nowMs) {
  const start = weekStart(nowMs) - n * 7 * DAY;
  const end = start + 6 * DAY;
  const [a, b] = [short.format(start), short.format(end)];
  return a.split(' ')[0] === b.split(' ')[0] ? `${a} – ${b.split(' ')[1]}` : `${a} – ${b}`;
}

/** Games (with ISO `kickoff`) grouped by weeks-ago: Map<number, game[]>, keys ascending. */
export function groupByWeek(games, nowMs) {
  const out = new Map();
  for (const g of games) {
    if (!g.kickoff) continue;
    const n = weeksAgo(Date.parse(g.kickoff), nowMs);
    if (n < 0) continue;
    if (!out.has(n)) out.set(n, []);
    out.get(n).push(g);
  }
  return new Map([...out].sort((a, b) => a[0] - b[0]));
}
