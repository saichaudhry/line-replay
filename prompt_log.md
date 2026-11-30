# Prompt log: Line Replay (Project 3)

> Authorship key: blocks marked **[Claude]** were written by Claude (Opus 5.5) as a factual record.
> Blocks marked **[Codex]** were written by Codex as a factual record.
> Prompts are quoted verbatim. Unlabeled personal commentary is written by Sai.

## Tools and models: which tool did which job
| Tool | Model | Used for |
| --- | --- | --- |
| Claude Code (CLI, terminal) | Claude Opus 5.5 | Probing the Kalshi API, scaffolding, backend `api/`, React components, CI |
| `kalshi-lookup` MCP server (my HW8 toolkit) | n/a | Live Kalshi tickers and raw field names before writing API code |
| `submission-check` skill (my HW8 toolkit) | n/a | *(planned)* Checking the repo against the brief before submitting |
| Codex (desktop app) | GPT-6 | Implementing `src/lib/movement.js`, enabling/adding tests, and documenting analysis choices |
| Me, by hand | n/a | *(planned, not yet done as of 11-29)* personal README prose and REFLECTION.md |

<!-- Sai: add any other tools you use (Codex as a reviewer, ChatGPT in the browser, etc.) and what each was for. -->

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

<!-- Sai: one or two sentences on WHY you picked these, in your own words. -->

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

<!--
Template for later entries. Paste your prompts VERBATIM: don't let Claude summarize them.

### 2026-11-DD: <what you worked on>
**Prompt N** (tool, model):
> exact text

What happened / what I kept / what I changed and why:
-->

## What I wrote or substantially modified myself
<!-- Sai fills this in as you go: file, function, and what you did. -->
- `src/lib/movement.js`: implemented with Codex; not claimed as handwritten work.

### 2026-11-29: movement analysis implementation

**[Codex]** Sai asked Codex to implement the five movement functions in the supplied
order, activate their tests, document the design choices, and commit after each
function. This entry summarizes the request; it is not a verbatim prompt quotation.
The implementation and additional tests in this session are AI-authored.

- `toMarginLadder`: skip null quotes, complement away-team probabilities, and sort
  the resulting home-margin rungs. The complement works because integer margins
  cannot equal a half-point strike.
- `marginPmf`: running-minimum repair followed by consecutive differences and
  tails. Codex added empty/single-rung and repeated-rise/nonmutation tests, and
  documented the bias toward earlier rungs in the README.
- `impliedWinProb`: exact 0.5 rung or linear interpolation across the nearest
  bracket. Added coverage for missing brackets, zero probability, and empty input;
  strengthened the interpolation assertion to check the exact expected estimate.
- `medianMargin`: interpolate the first pair bracketing 50%; choose the left
  endpoint of a flat 50% segment. Added exact-endpoint, flat-segment, asymmetric
  interpolation, empty-input, and missing-crossing tests.
- `steam`: greedy largest absolute change per start, disjoint inclusive intervals,
  signed changes sorted by magnitude, and all supplied hours included. Added tests
  for drops/rises, overlap, null gaps, exact thresholds, defaults, zero prices,
  tied endpoints, and short/empty series. Removed the unused TODO helper.

**[Codex]** Validation: `npm test` passed all 23 tests with no TODOs or skips;
`npm run build` succeeded. Each function was committed separately. Existing
frontend work was not included in these commits. No deployment or push was made.

### 2026-11-29 (evening) / 11-30: testing, loading, game page (Claude Code, Opus 5.5)
**Prompts** (verbatim):
> do the testing, loading, ad more tests, then let me know what i should do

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
- **Sanity check against reality:** at the final step of BAL@HOU, Sai's `marginPmf` puts 98% on "+3".
  ESPN's final score was HOU 26, BAL 23.
- **Tests:** 24 passing (including Sai's movement tests and a new game-day backend test).

### 2026-11-30: past matchups (Claude Code, Opus 5.5)
**Prompt** (verbatim):
> do past matchups as well ,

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
