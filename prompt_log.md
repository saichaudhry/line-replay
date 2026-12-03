# Prompt log: Line Replay (Project 3)

> Authorship key: blocks marked **[Claude]** were written by Claude (Opus 5.5) as a factual record.
> Prompts are quoted verbatim. Unlabeled personal commentary is written by Sai.

## Tools and models: which tool did which job
| Tool | Model | Used for |
| --- | --- | --- |
| Claude Code (CLI, terminal) | Claude Opus 5.5 | Probing the Kalshi API, scaffolding, backend `api/`, React components, CI |
| `kalshi-lookup` MCP server (my HW8 toolkit) | n/a | Live Kalshi tickers and raw field names before writing API code |
| `submission-check` skill (my HW8 toolkit) | n/a | Checking the repo against the brief before submitting (run 11-30) |
| Me, by hand | n/a | README prose, REFLECTION.md, and the `movement.js` rewrite (commit d32f056) |

## Process timeline

### 2026-11-07/08: groundwork (HW8, before the project window)
**[Claude]** Python CLI in `groundwork/` (`snapshot.py`, `report.py`). It records Kalshi NFL prices each time it is run
and reports the change. Its SPEC is `groundwork/SPEC-groundwork.md`. Built with Claude Code during HW8.

### 2026-11-29: choosing the project, spec, scaffold

**Prompt 1** (Claude Code, verbatim): my whole message was the Project 3 brief pasted from the
course page, with no other words.

**[Claude]** Claude found `~/p3-line-tracker` (Sai's HW8 groundwork), ruled out an unrelated work repo
as unsuitable for a public class project, and checked Sai's past submissions (Gridiron Board, The Sharp) for overlap. It also confirmed that Kalshi's public candlestick
endpoint has hourly history going back at least a week (and 1-minute candles for the last day) without
a key, which means a line-movement app has data on day one. It asked Sai four questions instead of
starting to build. Sai's answers, verbatim from the picker (all four were the option Claude marked
"Recommended"):

> Project: "Line tracker → web app (Recommended)"
> Which core piece will you write by hand: "Movement analysis (Recommended)"
> Stack: "Vite+React on Vercel (Recommended)"
> Publishing: "Yes, create it"

**[Claude]** Claude then drafted `SPEC.md` from those answers (labeled as a draft at the top), moved the HW8 code
into `groundwork/`, and scaffolded the app.

**[Claude]** Factual record of the rest of the session:
- **Commits:** b9597f1 (spec/groundwork move), 60084e2 (backend + 5 tests), d3646a5 (movement.js
  contract + 6 `todo` spec tests + CI), c9a3658 (frontend), 93d0d3d (README skeleton).
- **Things that went wrong and were caught by checking real data, not by tests:**
  1. A batch candlestick request with all 46 spread+total tickers failed, while 27 worked. Fix: chunk
     to 20 tickers per call.
  2. Claude's first `hourlyTimeline` rounded "now" DOWN to the hour, which silently dropped the live
     hour. Kalshi labels candles by the END of the hour, so the open hour's candle is stamped in the
     future. Symptom: MIN's last price showed 73.5¢ while the live quote was 83/84. Fix: round up, plus
     a regression test (`timeline includes the live hour`).
  3. Claude assumed Kalshi's `occurrence_datetime` was kickoff. A reviewer pass flagged prices jumping
     "3 hours before kickoff". Checking ESPN showed the field is the EXPECTED END of the game
     (BAL@HOU: ESPN 18:00Z, Kalshi 21:00Z). Claude had already told Sai that HOU's 73→41 drop was
     pre-kickoff steam. It was actually in-game scoring. Fix: `estimatedKickoff` = that time − 3h, plus a test.
     Kalshi and ESPN also disagree on which of NE@LAC and LV@CLE is the Sunday night game.
- **Deployed:** https://line-replay.vercel.app (Vercel, Git-connected, so a push to main redeploys).
  CI was green on the first push (run 46297557366).
- **Left for Sai on purpose:** every function body in `src/lib/movement.js`, at least one extra test,
  all README prose above the AI-labeled section, and REFLECTION.md (not created: the brief forbids
  an AI outline).

## What I wrote or substantially modified myself
- `src/lib/movement.js`: Wrote movement.js myself, README sections, and REFLECTIOn

### 2026-11-29 (evening) / 11-30: testing, loading, game page (Claude Code, Opus 5.5)
**Prompts** (verbatim):
> do the tests and make sure it loads correctly. then give a rundown on the backend.

> show me ui let's finish the main game

**[Claude]** Factual record:
- **Browser testing:** a scripted Chrome (puppeteer-core, kept outside the repo) drove the deployed site. It
  checked the slider, arrow keys, Space, play, chart and steam clicks, zoom, the Margin/Total toggle,
  histogram hover, error pages, and 375px width. The final count was 29/29 passing on production (commit 7ad7377).
- **Loading:** the replay page and recharts were split into a lazy chunk, so the home page JS went from
  ~585 kB to 149 kB.
- **Found by testing, then fixed:** finished games ran flat past the final whistle and still said "live".
  The favicon was missing (404). The dashed median line sat on top of the tallest histogram bar and
  blocked hovering it. On a phone, histogram text shrank until it couldn't be read.
- **Claude's own test bug:** the first hover check aimed below the 900px viewport and reported a
  false FAIL. It was fixed by using a taller viewport.
- **Game page:** Game day zoom uses 1-minute Kalshi candles on a 5-minute grid. The histogram bars
  are drawn at their true widths (probability per point). The page has a Margin/Total toggle and an
  in-game badge on steam moves.
- **Sanity check against reality:** at the final step of BAL@HOU, `marginPmf` in `movement.js` puts 98% on "+3".
  ESPN's final score was HOU 26, BAL 23.
- **Tests:** 24 passing (including the movement.js tests and a new game-day backend test).

### 2026-11-30: past matchups (Claude Code, Opus 5.5)
**Prompt** (verbatim):
> do past matchups as well

**[Claude]** Factual record:
- Kalshi lists finished games as `status=settled` events (54 of the first 200 came back with no
  markets attached and are skipped). A `min_close_ts` filter limits the list to the last 3 weeks: 43 games.
- Kalshi has no scores and no real kickoff, so ESPN's public scoreboard was added (no key). Checks:
  ESPN rejects date ranges (HTTP 400), so it is queried once per game date. All 43 games matched
  after mapping WSH→WAS and JAX→JAC.
- This exposed another bad Kalshi time. NE@LAC on 11-29 is listed for 04:20Z (end of a night game),
  but it settled at 00:11Z, and ESPN has kickoff at 21:05Z. Game day had been showing the wrong window
  for that game. Now ESPN's kickoff is used whenever it is available.
- Features: Upcoming / Past tabs, final scores on the cards, the score in the game title, and the real
  final margin/total marked on the histograms (NE 35, LAC 10 → "final −25", well beyond the ladder).
- Tests: 28 unit tests, including a simulated ESPN outage. 34/34 browser checks pass on production (commit 326a5fb).

### 2026-11-30: week picker for past games (Claude Code, Opus 5.5)
**Prompts** (verbatim):
> can we add past games for the past week so that it is not just future games

> yes let's add a week picker

**[Claude]** Factual record:
- The Past tab already listed 3 weeks of games, so Claude offered three options. Sai picked the week picker.
- NFL weeks run Tuesday to Monday in US Eastern time. A Monday-night kickoff (01:15 UTC Tuesday) has to
  stay with that Sunday's games, and a test covers that case. Each week has its own link (`#/past/1`), and switching weeks
  re-filters the list that was already fetched instead of fetching it again.
- Claude's own test bug: a browser check looked for "NOV 2" in capitals, but the day labels are only
  displayed in capitals through CSS. The text is "Nov 23", so the check reported a false FAIL. The check was fixed.
- 30 unit tests pass. CI is green, and all browser checks pass on production (commit b5dea65).

### 2026-11-30: SPEC.md and REVIEW.md (Claude Code, Opus 5.5 reviewer)

**[Claude]** Factual record:
- `REVIEW.md` follows the HW10 format: "REVIEW.md from a second agent… unedited agent output". The
  reviewer was a separate agent on a different model (Claude). It got only the repo path, the spec
  and the live URL, not Claude's own conclusions.
- It found no FAILs, 5 warnings and 7 notes. Claude fixed the ones in its own code:
  - F1, a malformed link (e.g. `#/%E0%A4%A`) blanked the whole page. Fixed by moving routing to
    `src/lib/route.js` with a regression test.
  - F3, a "final" game was inferred from any non-active market status. Now ESPN's completed flag is used,
    or Kalshi's post-game statuses when ESPN has no data.
  - F6, games with no kickoff were sorted oddly.
  - F8, Space was swallowed on a focused link.
- Not changed: F2/F4/F5 (rate-limit amplification, 7-day history cap, all-or-nothing loading) were judged
  acceptable for this project's scale. F7 (accessibility of SVG bars) was left as a known gap. F9 is about
  `steam()` in `movement.js` and was left to Sai.
- `SPEC.md`: the draft banner was replaced with an accurate note (written by Claude before any code, never
  edited), and a "What changed after this spec" list was added.
- 32 unit tests pass.

### 2026-12-02: logos, more pricing, player props (Claude Code, Opus 5.5)
**Prompt** (verbatim):
> let's work on the ux a little more, let's incorporate logos, more pricing, player props as well

**[Claude]** Factual record:
- Logos: ESPN's public logo CDN. All 32 team codes Kalshi uses were checked (each returned 200 when
  WAS and JAC were mapped to ESPN's `wsh`/`jax`). The resized 64px images are about 3 KB each, versus
  40 KB for the originals.
- More pricing: game cards show the moneyline as American odds next to the percentage. The game page
  has a new Prices panel listing every moneyline, spread and total rung at the selected hour, with the
  rung closest to 50¢ highlighted. It needed no backend change, because the game payload already had
  every rung's history.
- Player props: Kalshi lists per-player ladders under the same game code (`KXNFLPASSYDS`, `KXNFLRSHYDS`,
  `KXNFLRECYDS`, `KXNFLREC` and `KXNFLTD`, found by listing Kalshi's NFL series). The new endpoint
  `/api/props` loads them separately from the game, so the charts never wait for props. The implied line
  reuses Sai's `medianMargin`, the same way the totals panel does. `movement.js` was not changed. For
  finished games, Kalshi's prices are post-settlement (99¢/1¢), so the panel shows which thresholds
  paid out instead.
- Problems caught before shipping:
  - An untraded prop market reports a last price of "0.0000". That would have read as a real 0¢
    price, so a last price now only counts if the market has volume.
  - Many players' ladders never cross 50% (e.g. a receiver whose lowest rung is 45¢). The panel shows
    "line < 10" for these instead of a blank.
- Tests: 42 unit tests, including new `tests/format.test.js` and `tests/props.test.js` (one covers a live game where some rungs have already paid out). Browser checks
  pass on an upcoming game (KC@LAR) and a finished game (BAL@HOU), at 1280px and at 375px with no
  horizontal scroll.

### 2026-12-02: interactive lines and a market drawer (Claude Code, Opus 5.5)
**Prompt** (verbatim, with two screenshots of a trading screen showing two-sided ML/SPR/TOT rows and a candlestick chart):
> i want to be able to interact with the ux of the props and lines, more in depth  [Image #5] more like this stuff as well [Image #6]

**[Claude]** Factual record:
- Built on a separate branch (`interactive`) with a Vercel preview URL. The graded demo on `main` stayed
  unchanged while the video was being recorded, close to the deadline.
- A two-sided ML / SPR / TOT block sits under the scrubber. Spread and total use the rung nearest 50¢,
  and the other side of a line is 100 − its price.
- Every line is clickable: each moneyline, spread or total rung, and each player-prop threshold. A click
  opens a drawer with both sides of the book (bid/ask/odds), or the settled result, and a candlestick
  chart at 1M / 5M / 1H with an OHLC + volume readout on hover. This is a new endpoint,
  `/api/candles`. Quiet minutes with no trades are drawn as flat candles at the bid/ask midpoint.
- Tests: 45 unit tests (new `tests/candles.test.js`). 17/17 browser checks pass on an upcoming and a
  finished game, including 375px and Escape-to-close.

### 2026-12-03: the live game, scoring plays and better candles (Claude Code, Opus 5.5)
**Prompts** (verbatim, in order):
> finish and update it, improve the cnadles, more variance/excitement in the win probablility for past games let's do just the live game, improve the ui make sure it passes the rubric

> make sure all is done

(sent with the full Project 3 assignment page pasted in)

> how does the win probability work, let's add one more feature on this looks messy:

(sent with the text of a market drawer for the long-shot line HOU −27.5 pasted in: a flat 1¢ hourly chart whose axis read 1.1 / 4.2 / 7.3 / 10.4)

**[Claude]** Factual record:
- Why past games looked flat: the game-day view opened 2h before kickoff on a 5-minute grid, so the
  first 24 of 66 points were flat pre-game prices, and the last point (87¢) came before the
  overtime field goal settled the game. Now a started game's view runs from 10 min before kickoff to
  the final, on every 1-minute candle. For BAL@HOU that is 216 points, with HOU's price ranging from
  10.5¢ to 99¢. Only real Kalshi prices are drawn; nothing is smoothed or simulated.
- Scoring plays come from ESPN's game summary, joined to Kalshi's minute prices by real wall-clock time.
  Checked on BAL@HOU: the tying TD (20:46:40Z) sits on the 34→47¢ jump and the OT field goal on 75→99¢.
  A finished game now opens at kickoff (0–0) so Play runs the game. The scrubber shows the score at
  the selected minute, and clicking a score in the strip jumps there.
- Decisions made along the way:
  - Steam at 8¢ flagged almost the whole game on minute data, so the game-day threshold became 10¢.
    Sai's `steam()` is unchanged; only the window/threshold passed to it changed.
  - A score's market reaction is measured from 2 min before, because ESPN logs a play about a
    minute after the market has already moved.
- Candles: for a started game, 1M/5M cover the game instead of "the last 3h before kickoff+5h"
  (which missed the first half). Also added: round axis ticks, hollow up-candles, wheel / button zoom,
  drag to pan, a crosshair price tag, and scoring-play markers.
- Bugs Claude introduced and the browser checks caught:
  - Zooming in after hovering crashed the drawer: the hover index pointed past the new window.
    It is now clamped.
  - Switching 1M/5M showed the previous resolution's candles under the new label for one frame.
- Kalshi answered HTTP 429 during repeated test runs. `getJson` now retries twice with a backoff,
  then returns a 503 with a clear message.
- The "messy" drawer: the axis now uses round ticks and stays within 0–100¢. A line that barely moved
  gets a plain-language "quiet line" note. In the new game-window view, HOU −27.5 shows its real
  story: 7¢ at kickoff, 1¢ by the second quarter.
- Tests: 54 unit tests (new `tests/chart.test.js`; new cases in `tests/espn.test.js`, `tests/api.test.js`
  and `tests/candles.test.js`). 16/16 browser checks pass on BAL@HOU and KC@LAR, including 375px
  and no page errors.

