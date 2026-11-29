# SPEC: Kalshi NFL line tracker (Project 3 groundwork)

> Drafted with Claude from Sai's choices (Kalshi NFL, line movement, Python CLI). Edit before treating as final.

## Goal
Record Kalshi prices for NFL games over time so I can see how lines move before kickoff.
This is groundwork for Project 3, not the finished capstone.

## Constraints
- Python 3.9+, standard library only (no pip installs).
- Kalshi **public** API only. No API key, GET requests only, nothing that touches an account.
- Prices stored in integer cents.

## Deliverables
1. `snapshot.py`
2. `report.py`
3. `README.md` with: how to run both scripts, and a "Why I'm building this" section written by me (not AI).
4. `data/` folder with at least one real snapshot CSV committed.

## Acceptance criteria
1. `python3 snapshot.py BUF` appends one row per Kalshi market for that team's next game
   (moneyline, spread, total) to `data/snapshots.csv`, with a UTC timestamp.
2. Each row has: timestamp, event_ticker, market_ticker, market_type (moneyline/spread/total),
   label, yes_bid, yes_ask, last (all in cents), volume.
3. An unknown team code prints a clear error and exits non-zero, without writing anything.
4. `python3 report.py BUF` prints, for each market, the first and latest snapshot price and the change in cents.
5. Running `report.py` with no snapshot data prints a clear message instead of a traceback.
