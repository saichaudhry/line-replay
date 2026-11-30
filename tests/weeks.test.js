// NFL week grouping for the Past tab (drafted by Claude, see prompt_log.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weeksAgo, weekRange, groupByWeek } from '../src/lib/weeks.js';

const NOW = Date.parse('2026-11-30T15:00:00Z'); // Monday Nov 30, 10am ET

test('weeks run Tuesday to Monday in Eastern time', () => {
  assert.equal(weeksAgo(Date.parse('2026-11-29T18:00:00Z'), NOW), 0); // Sun Nov 29
  assert.equal(weeksAgo(Date.parse('2026-11-24T18:00:00Z'), NOW), 0); // Tue Nov 24 starts this week
  assert.equal(weeksAgo(Date.parse('2026-11-23T18:00:00Z'), NOW), 1); // Mon Nov 23 ends last week
  // Monday-night game: 01:15 UTC Tuesday is still Monday 8:15pm ET -> belongs with that Sunday
  assert.equal(weeksAgo(Date.parse('2026-11-24T01:15:00Z'), NOW), 1);
  assert.equal(weeksAgo(Date.parse('2026-11-15T18:00:00Z'), NOW), 2);
});

test('week labels and grouping', () => {
  assert.equal(weekRange(0, NOW), 'Nov 24 – 30');
  assert.equal(weekRange(1, NOW), 'Nov 17 – 23');
  const groups = groupByWeek(
    [
      { event: 'a', kickoff: '2026-11-29T18:00:00.000Z' },
      { event: 'b', kickoff: '2026-11-22T18:00:00.000Z' },
      { event: 'c', kickoff: '2026-11-24T01:15:00.000Z' },
      { event: 'd', kickoff: null },
    ],
    NOW,
  );
  assert.deepEqual([...groups.keys()], [0, 1]);
  assert.deepEqual(groups.get(1).map((g) => g.event), ['b', 'c']);
});
