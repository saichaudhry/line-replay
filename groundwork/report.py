#!/usr/bin/env python3
"""Report how Kalshi prices moved for an NFL team's game(s).

Usage: python3 report.py BUF

Reads data/snapshots.csv (written by snapshot.py) and prints, for each
market, the price in the first and latest snapshot and the change in cents.
"Price" is the last traded YES price. A market that has never traded has
last=0 and volume=0 in the data; it is shown as "-" rather than 0c.
"""

import csv
import os
import re
import sys
from collections import defaultdict

from snapshot import CSV_COLUMNS, CSV_PATH, NFL_TEAMS, SERIES, game_date

LINE_RE = re.compile(r"over (\d+(?:\.\d+)?) points", re.IGNORECASE)


def load_rows():
    """Return all snapshot rows, or [] if the CSV is missing or empty."""
    if not os.path.exists(CSV_PATH):
        return []
    with open(CSV_PATH, newline="") as f:
        reader = csv.DictReader(f)
        rows = list(reader)
        fieldnames = reader.fieldnames or []  # read while the file is still open
    missing = [c for c in CSV_COLUMNS if c not in fieldnames]
    if rows and missing:
        raise csv.Error("missing column(s): %s" % ", ".join(missing))
    return rows


def game_id_of(row):
    """"KXNFLSPREAD-26NOV09BUFMIN" -> "26NOV09BUFMIN"."""
    return row["event_ticker"].split("-", 1)[-1]


def team_game_ids(rows, team):
    """Game ids where `team` is one side, read from exact moneyline tickers.

    Moneyline market tickers end in the team code (KXNFLGAME-26NOV09BUFMIN-BUF),
    which avoids substring traps like "NO" inside "NOV".
    """
    ids = set()
    for row in rows:
        if row["market_type"] == "moneyline":
            if row["market_ticker"].rsplit("-", 1)[-1] == team:
                ids.add(game_id_of(row))
    return ids


def price(row):
    """Last traded price in cents, or None if the market has never traded."""
    try:
        last = int(row["last"])
    except (TypeError, ValueError):
        return None
    try:
        traded = float(row["volume"] or 0) > 0
    except ValueError:
        traded = True
    if last == 0 and not traded:
        return None
    return last


def fmt_price(cents):
    return "-" if cents is None else "%dc" % cents


def fmt_change(first, latest):
    if first is None or latest is None:
        return "n/a"
    diff = latest - first
    return "%+dc" % diff if diff else "0c"


def fmt_bid_ask(row):
    bid, ask = row.get("yes_bid", ""), row.get("yes_ask", "")
    if bid == "" and ask == "":
        return "-"
    return "%s/%s" % (bid or "-", ask or "-")


def sort_key(market_rows):
    """Sort markets by side then line number (BUF 1.5, BUF 2.5, ... MIN 1.5)."""
    row = market_rows[0]
    label = row["label"]
    m = LINE_RE.search(label)
    line = float(m.group(1)) if m else 0.0
    side = label[:m.start()] if m else label
    return (side, line, row["market_ticker"])


def print_game(game_id, rows):
    timestamps = sorted({r["timestamp"] for r in rows})
    newest = timestamps[-1]
    print("Game %s" % game_id)
    print("  %d snapshot(s): first %s, latest %s"
          % (len(timestamps), timestamps[0], newest))
    print("  Price = last traded YES price in cents ('-' = never traded)."
          " Bid/Ask is from the latest snapshot.")
    if len(timestamps) == 1:
        print("  Only one snapshot so far; run snapshot.py again later to see movement.")

    by_market = defaultdict(list)
    for r in rows:
        by_market[r["market_ticker"]].append(r)

    label_width = max(len("Market"), max(len(r["label"]) for r in rows))
    header = "  %-*s  %6s  %6s  %6s  %9s" % (
        label_width, "Market", "First", "Latest", "Change", "Bid/Ask")

    for market_type in SERIES:
        groups = [sorted(g, key=lambda r: r["timestamp"])
                  for g in by_market.values() if g[0]["market_type"] == market_type]
        if not groups:
            continue
        print()
        print("  %s" % market_type.upper())
        print(header)
        for g in sorted(groups, key=sort_key):
            first, latest = g[0], g[-1]
            p1, p2 = price(first), price(latest)
            note = "" if latest["timestamp"] == newest else "  (not in latest snapshot)"
            print("  %-*s  %6s  %6s  %6s  %9s%s" % (
                label_width, latest["label"], fmt_price(p1), fmt_price(p2),
                fmt_change(p1, p2), fmt_bid_ask(latest), note))
    print()


def main(argv):
    if len(argv) != 2:
        print("usage: python3 report.py TEAM   (e.g. BUF)", file=sys.stderr)
        return 2
    team = argv[1].strip().upper()
    if team not in NFL_TEAMS:
        print("error: unknown team code %r. Valid codes: %s"
              % (argv[1], ", ".join(sorted(NFL_TEAMS))), file=sys.stderr)
        return 2

    try:
        rows = load_rows()
    except (OSError, csv.Error) as e:
        print("error: could not read %s (%s)" % (os.path.relpath(CSV_PATH), e),
              file=sys.stderr)
        return 1
    if not rows:
        print("No snapshot data yet (%s is missing or empty).\n"
              "Run `python3 snapshot.py %s` first." % (os.path.relpath(CSV_PATH), team))
        return 1

    game_ids = team_game_ids(rows, team)
    if not game_ids:
        print("No snapshots for %s in %s.\nRun `python3 snapshot.py %s` first."
              % (team, os.path.relpath(CSV_PATH), team))
        return 1

    for game_id in sorted(game_ids, key=game_date):
        print_game(game_id, [r for r in rows if game_id_of(r) == game_id])
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
