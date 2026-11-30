# REVIEW: Line Replay vs SPEC.md

**Reviewer:** Independent review agent, model Claude Sonnet 5.5 (claude-sonnet-5-5). Read-only; no files in the repo were edited. Verified by reading code, running `npm test` and `npm run build`, and a handful of GETs against the live deployment.

Run results:
- `npm test`: 30 of 30 pass.
- `npm run build`: succeeds. Recharts is code-split into a separate chunk of about 445 kB (121 kB gzip).
- GitHub Actions: `gh run list` shows the last 3 `tests` runs on main as success.
- Live checks:
  - `/api/games` returns 200.
  - `/api/games?past=1` returns 200 in about 0.28s.
  - `/api/game?event=KXNFLGAME-26NOV29BALHOU` returns 200 in about 0.43s with 147 hourly points, 50 markets (29 spread, 19 total), and an ESPN score of 23–26.
  - `event=bogus` returns 400 `{"error":"Not an NFL game ticker: bogus"}`.
  - A well-formed but nonexistent ticker returns 404 `{"error":"No moneyline event for ..."}`.

## Acceptance criteria

| # | Criterion | Verdict | Evidence |
|---|---|---|---|
| 1 | Deployed URL lists real NFL games; a chosen game shows real charts within ~3s | PASS (timing only partly verified) | The live `/api/games` returns real Kalshi/ESPN games (CAR@TB, KC@LAR, ...). The game endpoint answered in 0.43s warm. The browser render was not measured (unverified), and a cold start was not measured. `App.jsx:8-9,126-129` fetches the data and the lazy Replay chunk in parallel. |
| 2 | Scrubbing updates the ML chart marker, margin histogram and consistency panel | PASS (WARN on wording) | The marker is `WinChart.jsx:27` (`ReferenceLine x={idx}`). The histogram is `Replay.jsx:161` (`analyzeHour(game, idx)`) feeding `Replay.jsx:221`. The consistency numbers are `Replay.jsx:164-166,182-184`. There is no standalone "consistency panel"; it is a stat tile plus a dashed implied line on the win chart (`WinChart.jsx:29`). |
| 3 | No spread markets, a Kalshi outage or a bad ticker shows a clear message | PASS | A bad ticker returns 400 (`kalshi.js:105-110`) and a missing event returns 404 (`kalshi.js:237`). An outage or timeout becomes a `KalshiError` 502 (`kalshi.js:123-128`). `respond.js:10-14` returns JSON errors. `api.js:3-18` turns any failure, including a non-JSON body, into a message. `App.jsx:113-123` shows an ErrorBox, and `App.jsx:144-152` is an error boundary. A game with no spreads shows "Kalshi has no spread markets" (`Replay.jsx:218-219`); a 404 on spread or total is tolerated (`kalshi.js:234`). See finding F1 for a crash in this area. |
| 4 | `npm test` passes in CI on every push, with tests for `movement.js` and price parsing | PASS | `.github/workflows/tests.yml:1-16` runs on push and pull_request and runs `npm ci`, `npm test` and `npm run build`. `tests/movement.test.js` has 14 tests. `tests/kalshi.test.js` covers `dollarsToCents`, `candleCents` and `alignToTimeline`. Recent runs are green. |
| 5 | No API keys in the repo or git history | PASS | Source has no secrets. `.env.local` (a Vercel-generated file that holds `VERCEL_OIDC_TOKEN`) exists on disk. It is not tracked (`git ls-files` shows no env files) and is matched by `.gitignore:3`. No env, key or pem filenames appear in any commit's file list. A grep of the last 50 commits found only the word "secret" in README and SPEC prose. This is not a full-history entropy scan. |

## Features

| # | Feature | Verdict | Evidence |
|---|---|---|---|
| 1 | Game picker: upcoming and live games, kickoff and current ML | PASS | `GamePicker.jsx:5-54`; ML shown as the bid/ask midpoint (`:43,51`); "live now" and "est." labels (`:34-38`); kickoff from ESPN with a Kalshi fallback (`kalshi.js:190-191`). Past tab and week grouping are extras. |
| 2 | Win-probability chart; hourly, with 1-minute for the last 24h as a stretch | PASS | `WinChart.jsx`; hourly series from `kalshi.js:256-259`. The stretch is done differently: a "Game day" mode uses 1-minute candles sampled every 5 minutes (`kalshi.js:9-11,250-255`), not "the last 24h". |
| 3 | Margin distribution with median (implied spread) | PASS | `movement.js:50-71` (pmf), `:112-134` (median); `Histogram.jsx` draws it with the median marker (`:98-105`). Bar height is per-point density, which is a good choice for unequal bucket widths. |
| 4 | Time scrubber: drag or play | PASS | `Scrubber.jsx:9-22`, play loop `Replay.jsx:125-140`, keyboard handling `:143-157`. |
| 5 | ML vs spread consistency over time | PASS (WARN) | `impliedWinSeries` (`analysis.js:53-61`) is plotted as a dashed line, and the gap is a stat with a 3¢ warn flag (`Replay.jsx:184`). The gap itself is not plotted as its own series. |
| 6 | Steam list with time and size | PASS | `movement.js:146-207`, `SteamList.jsx`, and shaded areas on the chart (`WinChart.jsx:22-24`). |
| 7 | Stretch: totals distribution, NCAAF, shareable URL | PARTIAL | Totals: done (`analysis.js:28-38`, `Replay.jsx:225-231`). Shareable URL per game: done via hash route (`App.jsx:11-17`), but not per hour. NCAAF: not done (`SERIES` in `kalshi.js:7` is NFL only). |
| movement.js | Sai's five pure functions, with tests | PASS (signatures differ) | All five exist and are pure. The signatures differ from SPEC: `steam(series, {windowHours, minCents})` takes an options object, not positional arguments. `toMarginLadder(spreads, home)` takes `{team, strike, cents}` quotes, not market objects. |

## Findings

**F1 (warn): a malformed URL hash blanks the whole app.**
- Location: `src/App.jsx:17`, called at `:20` as the `useState` initializer and at `:22` in the hashchange handler.
- `readRoute` calls `decodeURIComponent` with no try/catch. I confirmed in node that `decodeURIComponent('%E0%A4%A')` throws `URIError: URI malformed`.
- Scenario: someone opens `https://line-replay.vercel.app/#/%E0%A4%A` (or a link mangled by a chat client). `App` throws while rendering and is not under any error boundary (`Boundary` only wraps `Replay`), so the page is blank. This directly contradicts acceptance criterion 3's "not a blank page or crash" for a bad ticker in the URL.
- The normal bad-ticker path, `#/bogus`, does work and shows the API's error.

**F2 (warn): `/api/game` errors are uncacheable, and valid-looking tickers are an upstream amplifier.**
- Location: `api/_lib/respond.js:10-14` (no `cache-control` on errors), `api/_lib/kalshi.js:233-236`.
- Every request for a well-formed but nonexistent ticker (for example `KXNFLGAME-26NOV29AAABBB`) hits Kalshi once per series (3 calls) plus one ESPN call, and is not cached. The cache key also includes the whole query string, so extra junk params defeat CDN caching of good responses.
- Scenario: a script looping over team-code combinations burns the shared Kalshi/ESPN rate limit and could make the real app return 502s. There is no rate limiting or allow-list of tickers drawn from `/api/games`. Severity is low for a class project. Not load-tested (unverified).

**F3 (warn): "final" is inferred from market status being not "active".**
- Location: `kalshi.js:265`.
- Any moneyline market that is not `active` (for example `initialized`, `inactive` or `closed` during a pause) is treated as a finished game. `trimToLastCandle` then cuts the timeline to the last candle, and the UI labels the last point "final" (`Scrubber.jsx:25`).
- Scenario: a market that is not yet open but already listed, or one briefly paused, would show as "final". I could not trigger this against live data (unverified). The ESPN `state`/`completed` flags, already fetched, would be a more reliable signal.

**F4 (warn): history is capped at 7 days, versus the spec's "from day one".**
- Location: `kalshi.js:231,257-258` (`days = 7`).
- `startTs = max(first market open, now - 7 days)`. Kalshi NFL markets usually open about a week ahead, so this mostly loses nothing, but games listed earlier get silently truncated with no UI note. The live sample shows a 147-hour timeline (about 6 days), which is consistent.

**F5 (warn): one failed upstream call fails the whole game load.**
- Location: `kalshi.js:233-236` and `:209-218` (`Promise.all`).
- A transient 5xx from the spread or total event, or from any one of the candlestick chunks, makes the entire page fail with 502 even though the moneyline data is fine. Spec criterion 3 is still met, because a clear message is shown, but there is no partial degradation.

**F6 (note): `listGames` does not handle a missing kickoff cleanly.**
- Location: `kalshi.js:202`.
- `String(null)` sorts as "null", which orders unexpectedly relative to ISO dates (digits sort before "n", so null-kickoff games go last in ascending order but first in the past list). `GamePicker` groups them under "TBD" (`format.js:4`). Cosmetic only.

**F7 (note): histogram bars are not keyboard- or screen-reader-accessible.**
- Location: `Histogram.jsx:79-91`.
- Bars are `<rect>` elements with only mouse handlers: no `tabIndex`, no role, no per-bar label. The SVG is `role="img"` with a generic label (`:70`), so the distribution values are not exposed except the median in text. The win chart (`WinChart.jsx`) has no accessible description either. The scrubber input has no `aria-valuetext`, so it announces a raw index rather than a time (`Scrubber.jsx:12-22`).
- On touch devices, hover is replaced by tap (the `onClick` at `:89`), which works.

**F8 (note): keyboard shortcuts attach to `window`.**
- Location: `Replay.jsx:143-157`.
- The handler skips INPUT, BUTTON, TEXTAREA and SELECT targets, which avoids double stepping. A focused link (`<a>`) is not excluded, so Space is swallowed with `preventDefault` when focus is on the "← all games" link. Minor.

**F9 (note): the steam detector is net-change, not strictly "one-direction".**
- Location: `movement.js:146-207`.
- It compares the start price with each later price in the window and takes the largest net difference. A price that spikes up 8¢ and then falls back 7¢ within the window reports about 1¢ and no steam. After accepting a move the cursor jumps past its end (`:200`), so overlapping moves are skipped. This is documented in the comment and tests, and acceptable for the spec text, but it is "largest net move in a window" rather than "biggest one-direction moves".

**F10 (note): `impliedWinProb` returns null unless strikes straddle 0.5.**
- Location: `movement.js:80-104`.
- This is intended and tested: no extrapolation. With a typical ladder this happens only when the ladder is truncated near the pick'em line, in which case the stat shows "–".

**F11 (note): `Replay` play effect restarts from the window start when `playing` flips on at the end.**
- Location: `Replay.jsx:125-140`.
- The `idx >= to` check intentionally reads a stale `idx` (hence the eslint-disable). Works as designed; flagging only because the deps array omits `idx`.

**F12 (note): no security headers or CORS policy are configured, and the API is open.**
- Evidence: the live response carries `access-control-allow-origin: *`, which is Vercel's default for static assets.
- This is harmless here because everything served is public data. No secrets are involved.

**Mobile:** the viewport meta tag is present (`index.html:4`). The histogram resizes to its container width (`Histogram.jsx:23-31`) and uses fewer ticks when narrow (`:50`). Media queries exist at 760px in `src/styles.css:79,107,136`. I did not render on a phone, so layout quality is unverified.

**Clean points worth noting:**
- Input validation for the ticker is strict (`kalshi.js:107`), so there is no path or SSRF injection into the Kalshi URL.
- ESPN failure degrades silently to an estimate (`espn.js:48-61`).
- Timeline rounding for the live hour is handled and tested (`kalshi.js:71-73`).
- The Kalshi API is only ever called with GET and no credentials.

## Beyond the spec

- **Past games tab** with NFL-week grouping (Tuesday to Monday, Eastern time) (`src/lib/weeks.js`, `App.jsx:56-111`, `api/games.js` with `?past=1`). Not in SPEC.
- **ESPN integration** (`api/_lib/espn.js`) for real kickoff times and final scores, shown in the picker and title and drawn as an "actual result" marker on the histograms (`Replay.jsx:171-173`, `Histogram.jsx:106-112`). SPEC only mentions Kalshi, so this adds a second external dependency. It is optional and fails soft. The SPEC constraint "Kalshi public API only" is about not touching accounts, so this is a mild deviation, not a violation.
- **Game-day 5-minute mode** (`detail=game`, `kickoff-2h` to `kickoff+5h`), replacing the spec's "1-minute for the last 24h" stretch with a different window and 5-minute sampling.
- **48h zoom** and a zoom control (`Replay.jsx:31-35`).
- **Hash-based routing** for shareable per-game links (`App.jsx:11-17`). The spec's stretch asked for per-game-and-hour URLs; the hour is not encoded.
- **Edge caching** headers in `respond.js` (`s-maxage` 30 to 300s with stale-while-revalidate).
- **Local dev API shim** in `vite.config.js:5-27`, mapping `/api/*` to the serverless functions without a Vercel login. Its catch block returns 404 "No API route" for any error thrown in a handler, which can mislabel real errors during local development (dev-only).
- **`analysis.js` glue layer** that wraps each analysis in `attempt()` so one throwing panel only blanks itself. This was designed for the spec's "Sai writes movement.js later" workflow and is still in place after the functions were written.
- **`movement.js` API difference** from the SPEC: `steam` takes an options object, and `toMarginLadder` takes quote triples rather than market objects (see Features).
- The README, REFLECTION and prompt_log files are present but not part of the spec's criteria. The "own-words" requirement on Sai's parts (movement analysis and reflection) is not checked here, so authorship is unverified.
