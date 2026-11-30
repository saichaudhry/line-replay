// Hash routing (drafted by Claude). Regression test for REVIEW.md F1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHash, isPast, pastWeek } from '../src/lib/route.js';

test('parseHash never throws, even on a malformed percent-escape', () => {
  assert.equal(parseHash('#/KXNFLGAME-26NOV29BALHOU'), 'KXNFLGAME-26NOV29BALHOU');
  assert.equal(parseHash('#/'), null);
  assert.equal(parseHash(''), null);
  assert.equal(parseHash('#/%E0%A4%A'), '%E0%A4%A'); // decodeURIComponent would throw URIError
});

test('past routes map to weeks, capped at 2 weeks ago', () => {
  assert.equal(isPast('past'), true);
  assert.equal(isPast('past/1'), true);
  assert.equal(isPast('KXNFLGAME-26NOV29BALHOU'), false);
  assert.equal(pastWeek('past'), 0);
  assert.equal(pastWeek('past/1'), 1);
  assert.equal(pastWeek('past/9'), 2);
});
