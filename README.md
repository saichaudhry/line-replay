# Line Replay

**Live:** https://line-replay.vercel.app · **CI:** ![tests](https://github.com/saichaudhry/line-replay/actions/workflows/tests.yml/badge.svg)

<!--
Sai: everything above the "AI-generated" heading must be written by you (brief: "Write this yourself").
The brief requires these sections. Delete each comment once you've written the section.
-->

## What it does
<!-- your words -->

## How to use it
<!-- your words -->

## Features I'm most proud of
<!-- your words: the margin distribution? the hand-written analysis? the replay? -->

## How I used AI
<!-- your words: brief summary + citations for anything that produced a substantial portion of the code
     (e.g. "api/ and src/components/ were drafted by Claude Opus 5.5 in Claude Code; see prompt_log.md").
     Record any personally written parts separately; movement.js was implemented with Codex. -->

## Secrets
<!-- your words. Facts: the app uses only Kalshi's public, unsigned GET endpoints, so there are no API keys.
     .env* is gitignored; the only local env file is Vercel's auto-generated .env.local (OIDC token), never committed. -->

---

## AI-generated documentation (Claude Opus 5.5 / Claude Code; Codex additions labeled below)

### Run it locally
Requires Node 20+.
```sh
npm install
npm run dev        # http://localhost:5173; the API routes run in-process via a Vite plugin
npm test           # node:test suite (tests/)
npm run build      # production bundle in dist/
```
No environment variables or accounts are needed.

### Architecture
```
browser (React, src/)
   │ fetch
   ▼
api/games.js   GET /api/games              open NFL games, soonest first      (cached 60s at the CDN)
api/game.js    GET /api/game?event=TICKER  ML + spread + total markets with   (cached 120s)
               aligned hourly price history
   │ unsigned GET
   ▼
Kalshi public API  /events, /markets/candlesticks (batched 20 tickers per call)
ESPN public scoreboard  real kickoff times + final scores (optional: on failure the app
                        falls back to Kalshi's end time − 3h and shows no scores)
```
- `api/_lib/espn.js`: ESPN scoreboard per game date, joined to Kalshi by team codes (ESPN `WSH`/`JAX`
  = Kalshi `WAS`/`JAC`). Kalshi has no kickoff time (its NFL time field is the expected END of the game,
  and it can be wrong) and no scores, so ESPN fills both.
- `GET /api/games?past=1`: finished games from the last 3 weeks (Kalshi `status=settled`).
- `GET /api/game?event=…&detail=game`: 1-minute candles on a 5-minute grid, 2h before to 5h after kickoff.
- `api/_lib/kalshi.js`: fetch with timeouts, dollar-string → cents parsing, and alignment of sparse
  hourly candles onto one shared timeline (carry-forward). Kalshi labels a candle by the end of its
  hour, so the timeline runs to the end of the current hour to include live prices.
- `src/lib/movement.js`: pure analysis (spread ladder → margin distribution, implied win %,
  implied spread, steam). Codex implemented the bodies and enabled/extended the tests;
  Claude wrote the original signatures/docs and spec tests. See `prompt_log.md`.
- `src/lib/analysis.js`: runs each analysis per hour inside a try/catch, so one failing function
  blanks only its own panel.
- Errors: Kalshi timeouts/HTTP errors → 502 JSON `{error}`; bad ticker → 400; unknown game → 404.
  The UI shows the message with a retry link.

### Groundwork
`groundwork/` is the HW8 Python CLI this project grew from (`snapshot.py`, `report.py`). See its README.

### Movement analysis choices (Codex)
- **Margin distribution:** use a running minimum of cumulative probabilities from
  left to right. A quote can never increase the repaired probability, so successive
  differences are nonnegative and telescope to 1 including both tails. This is
  simple to explain, preserves clean ladders exactly, and leaves the input unchanged.
  The tradeoff is that it trusts earlier rungs: a stale low quote can suppress later
  ones. Empty input returns no buckets (`[]`); a single rung produces two tails.
- **Implied win probability:** use the raw 0.5-margin rung when present; otherwise
  linearly interpolate between its nearest neighbours. Return `null` without a
  bracket instead of extrapolating. This is a rough estimate because integer NFL
  margins are unevenly distributed (for example, 3 and 7 are more common than 1).
  The running-minimum repair applies only to the distribution, not this estimate.
- **Median margin:** linearly interpolate the first adjacent pair of raw rungs
  that brackets 50%, including exact endpoints. A flat 50% segment uses its left
  endpoint; fewer than two rungs or no crossing returns `null`. Noisy ladders can
  cross more than once, so this is an estimate rather than a unique fitted median.
- **Steam:** include all supplied hours, including in-game hours. The function
  receives prices only, with no kickoff metadata, so these are price moves and
  should not all be interpreted as pregame betting signals. At each quoted start,
  choose the largest absolute change within the window (earliest endpoint on a
  tie), accept it when it meets the threshold, and resume after its end hour.
  This greedy choice prevents shared hours but does not optimize the set globally.
  Null quotes are skipped without compressing time. Results are sorted by absolute
  size, with signed `change` preserving direction; defaults are 3 hours and 4 cents.
