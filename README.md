# Line Replay

**Live:** [Line Replay](https://line-replay.vercel.app) · **CI:** ![tests](https://github.com/saichaudhry/line-replay/actions/workflows/tests.yml/badge.svg)

## What it does

Line Replay lets you replay how Kalshi NFL markets changed over time. You can explore moneyline, spread, and total prices, see the market’s implied margin distribution, and identify large price movements.

The project builds on my HW8 Python tool, which recorded price snapshots and reported changes. I expanded that idea into a web app with interactive charts, replay controls, and past matchups. Kalshi supplies the market data, while ESPN supplies kickoff times and final scores when available.

## How to use it

Open the live app and choose a game from the Upcoming or Past tab. On the game page, press play to replay the timeline or use the slider to inspect a particular moment. You can also use the arrow keys to step through time and Space to toggle playback.

Watch how the prices and distributions change as you move through the game. Switch between Margin and Total to explore different outcomes, or use Game day zoom for a closer view around kickoff. For completed games, compare the market’s expectations with the final score and the marked final result.

No account or API key is required.

## Features I'm most proud of

- **Building on my existing work:** I reused my HW8 groundwork and Kalshi MCP tool to develop a more complete application.
- **Movement analysis:** I wrote the original function bodies in `src/lib/movement.js` from contracts Claude drafted. The calculations turn spread quotes into margin probabilities, estimate the implied spread and win probability, and detect large price moves.
- **Interactive replay:** The timeline connects price changes with the distributions, making it easier to explore how expectations developed.
- **Past matchups:** Final scores and result markers let users compare the market’s expectations with what actually happened.

## How I used AI

I used Claude Code in the terminal with Claude Opus 5.5 for API investigation, scaffolding, much of `api/` and `src/components/`, testing, and CI setup. I also used my existing `kalshi-lookup` MCP server to check live tickers and raw field names before writing API code.

Claude drafted the movement-analysis function signatures, documentation, and initial test contracts. I wrote the original implementation.

I used AI through an iterative process of requesting changes, reviewing results, and checking behavior against real data. Those checks caught incorrect assumptions about candle timestamps and kickoff times. The development prompts and implementation history are recorded in [prompt_log.md](prompt_log.md).

## Secrets

The app reads Kalshi’s public, unsigned endpoints and ESPN’s public scoreboard, so it does not require API keys or account credentials.

Environment files matching `.env*` are ignored by Git. Vercel’s automatically generated local environment file can contain an OIDC token and should remain local. No credentials need to be added to the source code to run the app.

---

---

## AI-generated documentation (Claude Opus 5.5)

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
api/props.js   GET /api/props?event=TICKER player-prop ladders for the game   (cached 60s)
               (current quotes, or settled results)
api/candles.js GET /api/candles?ticker=T&res=1m|5m|1h[&start&end]  OHLC     (cached 30–120s)
               candles for one market, for the click-through market drawer
   │ unsigned GET
   ▼
Kalshi public API  /events, /markets/candlesticks (batched 20 tickers per call)
ESPN public scoreboard  real kickoff times + final scores (optional: on failure the app
                        falls back to Kalshi's end time − 3h and shows no scores)
ESPN game summary       scoring plays with real wall-clock times (optional: none on failure)
```
- `api/_lib/espn.js`: ESPN scoreboard per game date, joined to Kalshi by team codes (ESPN `WSH`/`JAX`
  = Kalshi `WAS`/`JAC`). Kalshi has no kickoff time (its NFL time field is the expected END of the game,
  and it can be wrong) and no scores, so ESPN fills both.
- `GET /api/games?past=1`: finished games from the last 3 weeks (Kalshi `status=settled`).
- `GET /api/game?event=…&detail=game` (changed 2026-12-03): every 1-minute candle over the game itself,
  10 min before kickoff to the final (2h before kickoff while the game hasn't started, or when kickoff
  is only Kalshi's estimate), plus ESPN scoring plays. ESPN's `scoringPlays` list has no real time, so
  each play is joined by id to the same play in `drives[].plays[]`, which has a `wallclock`
  (`parseScoringPlays` in `api/_lib/espn.js`). The win chart puts a dot on each score, and the strip
  under it shows each score's market reaction (home moneyline 2 min before vs 3 min after,
  `playSwings` in `src/lib/analysis.js`). Steam on minute data is 10¢+ within 30 one-minute steps.
- Market drawer candles (2026-12-03): for games that have started, 1M/5M cover kickoff → final
  (`candleWindow` in `api/_lib/candles.js`); 1H is always the last 7 days. The chart zooms (wheel or
  − / +) and pans (drag) over a window of candles (`zoomView`/`panView` in `src/lib/chart.js`), with
  round axis ticks, a crosshair price tag, scoring-play markers, and a "quiet line" note when a
  market barely moved (`quietMarket`).
- `api/_lib/props.js` (added 2026-12-02): Kalshi's per-player ladders (passing/rushing/receiving yards,
  receptions, touchdowns). A rung "225+" at c¢ is P(stat > 224.5), so the implied line reuses
  `medianMargin` the same way the totals distribution does. A snapshot only, not replayed: a game has
  300–450 prop markets, and their history would cost ~20 more Kalshi calls per page view.
- Logos come from ESPN's public CDN (`src/lib/teams.js`), resized to 64px. Prices are also shown as
  American odds (`americanOdds` in `src/lib/format.js`: 60¢ → −150, 40¢ → +150).
- `api/_lib/kalshi.js`: fetch with timeouts, dollar-string → cents parsing, and alignment of sparse
  hourly candles onto one shared timeline (carry-forward). Kalshi labels a candle by the end of its
  hour, so the timeline runs to the end of the current hour to include live prices.
- `src/lib/movement.js`: pure analysis (spread ladder → margin distribution, implied win %,
  implied spread, steam). C
  Claude wrote the original signatures/docs and spec tests. See `prompt_log.md`.
- `src/lib/analysis.js`: runs each analysis per hour inside a try/catch, so one failing function
  blanks only its own panel.
- Errors: Kalshi timeouts/HTTP errors → 502 JSON `{error}`; bad ticker → 400; unknown game → 404.
  Kalshi rate limits (HTTP 429) are retried twice with a short backoff, then become a 503 that says so.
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
