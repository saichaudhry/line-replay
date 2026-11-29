# Kalshi NFL line tracker

Records Kalshi prices for an NFL team's next game over time, then reports how
the lines moved. Groundwork for Project 3 (see `SPEC.md`).

- Python 3.9+, standard library only. Nothing to install.
- Uses Kalshi's **public** API only: GET requests, no API key, no account access.

## How to run

### 1. Take a snapshot

```sh
python3 snapshot.py BUF
```

This finds BUF's next open game on Kalshi and appends one row per market
(moneyline, every spread line, every total line) to `data/snapshots.csv`,
all with the same UTC timestamp. Example output:

```
2026-11-08T06:04:48Z: wrote 46 rows for 26NOV09BUFMIN (2 moneyline, 25 spread, 19 total) to data/snapshots.csv
```

Run it again whenever you want another data point (for example a few times
before kickoff). Each run adds rows; nothing is overwritten.

Team codes are the ones Kalshi uses: `ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN
DET GB HOU IND JAC KC LAC LAR LV MIA MIN NE NO NYG NYJ PHI PIT SEA SF TB TEN
WAS`. Note `JAC`, not `JAX`. Lowercase works too. An unknown code prints an
error and writes nothing.

### 2. Report line movement

```sh
python3 report.py BUF
```

For each market in the snapshots for BUF's game(s), this prints the price in
the first snapshot, the price in the latest snapshot, and the change in cents,
plus the current bid/ask. Excerpt:

```
Game 26NOV09BUFMIN
  2 snapshot(s): first 2026-11-07T21:13:09Z, latest 2026-11-08T06:04:48Z
  Price = last traded YES price in cents ('-' = never traded). Bid/Ask is from the latest snapshot.

  MONEYLINE
  Market                               First  Latest  Change    Bid/Ask
  Buffalo                                61c     62c     +1c      61/62
  Minnesota                              39c     39c      0c      38/39
  ...
  TOTAL
  Market                               First  Latest  Change    Bid/Ask
  Over 25.5 points                         -       -     n/a      94/96
  ...
  Over 49.5 points                       38c     34c     -4c      33/34
```

If there is no snapshot data yet (or none for that team), it says so and tells
you to run `snapshot.py` first.

### Exit codes

Both scripts: `0` success, `1` no data / Kalshi API problem, `2` bad usage or
unknown team code.

## Data format

`data/snapshots.csv`, one row per market per snapshot:

| column | meaning |
| --- | --- |
| `timestamp` | UTC time of the snapshot, e.g. `2026-11-08T06:04:48Z` |
| `event_ticker` | Kalshi event, e.g. `KXNFLSPREAD-26NOV09BUFMIN` |
| `market_ticker` | Kalshi market, e.g. `KXNFLSPREAD-26NOV09BUFMIN-BUF4` |
| `market_type` | `moneyline`, `spread`, or `total` |
| `label` | Kalshi's description of the YES side, e.g. `Buffalo wins by over 3.5 points` |
| `yes_bid`, `yes_ask`, `last` | YES-side prices in integer cents (61 = $0.61 = ~61% implied) |
| `volume` | contracts traded so far (Kalshi allows fractional contracts) |

A market with `last` = 0 and `volume` = 0 has never traded; `0` there means
"no trade yet", not a price of 0c. `report.py` shows those as `-`.

`last` is the most recent trade, so on thin markets it can sit outside the
current bid/ask. That's why the report shows bid/ask next to it.

## Why I'm building this

