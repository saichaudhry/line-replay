# SPEC: Line Replay (Project 3)

> **Written by Claude (Opus 5.5, Claude Code) on 2026-11-29, before any app code**, from Sai's four
> answers (project = line tracker → web app, Sai owns the movement analysis, Vite+React on Vercel,
> public repo). It was not edited afterwards; the section at the bottom lists how the built app differs.
> An independent agent's review of the code against this spec is in `REVIEW.md`.

## Goal
Pick an NFL game and **replay how Kalshi's market priced it**: the moneyline, the full spread
ladder and the total ladder, hour by hour, up to now. The core idea is that Kalshi's ~27 spread
strikes, taken together, form a **probability distribution over the final margin**. The app
shows that distribution and how it changed over time.

This grows out of `groundwork/` (the HW8 Python CLI). The CLI could only see the snapshots
I took myself. The web app uses Kalshi's public candlestick history, so every game has
history from day one.

## Constraints
- Kalshi **public** API only: unsigned GET requests, no key, nothing that touches an account.
- Prices are integer cents in the app. Kalshi sends dollar strings (`"0.4600"`).
- Stack: Vite + React frontend; Vercel serverless functions in `api/` as the backend.
- No secrets in the repo. (v1 needs none. If one is added later, it goes in Vercel env vars.)

## Architecture
```
browser (React)  --fetch-->  /api/games            list upcoming + live NFL games
                 --fetch-->  /api/game?event=...   ML + spread + total markets and their
                                                   aligned hourly price history
api/_lib/kalshi.js   Kalshi GET helpers, dollar->cent parsing, aligning candles to one timeline
src/lib/movement.js  SAI WRITES THIS: ladder -> margin distribution, implied win %, steam
src/components/*     chart, ladder histogram, time scrubber
```

## Features (MVP first, then stretch)
1. **Game picker**: upcoming and live NFL games, with kickoff time and current ML.
2. **Win-probability chart**: ML price over time (hourly; 1-minute for the last 24h as a stretch goal).
3. **Margin distribution**: the spread ladder at the selected hour turned into a histogram of
   final margin, with its median (= the market's implied spread).
4. **Time scrubber**: drag or press play to replay the distribution and the charts through history.
5. **ML vs spread consistency**: ML win % against the win % implied by the spread ladder, over
   time. A gap means the two markets disagree.
6. **Steam list**: the biggest one-direction moves in a window, with time and size.
7. Stretch: totals distribution, NCAAF, a shareable URL per game and hour.

## Sai's hand-written part: `src/lib/movement.js`
Pure functions with no I/O. The signatures and tests are given; Sai writes the bodies and adds tests.
- `toMarginLadder(markets, homeTeam)`: "X wins by over k" markets → P(home margin > m) points
- `marginPmf(ladder)`: those cumulative points → a probability for each margin bucket. Must
  handle non-monotone prices (the market is noisy) and sum to 1.
- `impliedWinProb(ladder)`: P(home margin > 0) from the ladder
- `medianMargin(pmf)`: the market's implied spread
- `steam(series, windowHours, minCents)`: one-direction moves of at least `minCents` within a window

## Acceptance criteria
1. The deployed URL lists real NFL games. Choosing one shows real charts within ~3s.
2. Scrubbing to any hour updates the ML chart marker, the margin histogram and the consistency
   panel to that hour.
3. A game with no spread markets, a Kalshi outage, or a bad event ticker shows a clear
   message, not a blank page or a crash.
4. `npm test` passes in CI (GitHub Actions) on every push, with tests covering `movement.js`
   and the price parsing.
5. No API keys anywhere in the repo or git history.

## What changed after this spec (added 2026-11-30, by Claude)
- **ESPN scoreboard added** as a second public API (no key) for real kickoff times and final scores.
  Kalshi's NFL time field turned out to be the expected *end* of the game, and was wrong for at least
  one game (NE@LAC, 11-29).
- **Past games**: finished games from the last 3 NFL weeks, with a week picker and final scores. The
  actual result is marked on the histograms.
- **Game day mode** replaces the "1-minute for the last 24h" stretch goal: 1-minute candles sampled every
  5 minutes, from 2h before kickoff to the end of the game. Zoom also offers Week / 48h.
- **Totals distribution** (a stretch goal) is done; NCAAF and per-hour share links are not.
- **`movement.js` signatures** differ slightly from the list above: `steam` takes an options object and
  `toMarginLadder` takes `{team, strike, cents}` quotes (see `REVIEW.md`).
- **Review fixes** (`REVIEW.md`): F1 malformed-link crash, F3 "final" detection, F6 sort order, F8 Space key.
- **Added 2026-12-02** (Sai asked for logos, more pricing and player props): team logos, American odds,
  a price board with every moneyline/spread/total rung at the selected step, and a player-props panel
  (`/api/props`) with current quotes and implied lines, or settled results for finished games.

