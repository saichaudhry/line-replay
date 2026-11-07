#!/usr/bin/env python3
"""Snapshot Kalshi prices for an NFL team's next game.

Usage: python3 snapshot.py BUF

Appends one row per Kalshi market (moneyline, spread, total) for the team's
next open game to data/snapshots.csv. Uses only the public Kalshi API (GET
requests, no API key) and the Python standard library.
"""

import csv
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation

API_BASE = "https://api.elections.kalshi.com/trade-api/v2"
USER_AGENT = "p3-line-tracker/0.1"
TIMEOUT_SECONDS = 20

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
CSV_PATH = os.path.join(DATA_DIR, "snapshots.csv")
CSV_COLUMNS = [
    "timestamp", "event_ticker", "market_ticker", "market_type",
    "label", "yes_bid", "yes_ask", "last", "volume",
]

# Kalshi series ticker for each market type. The game-specific part of the
# event ticker (e.g. "26NOV09BUFMIN") is shared across all three series.
SERIES = {
    "moneyline": "KXNFLGAME",
    "spread": "KXNFLSPREAD",
    "total": "KXNFLTOTAL",
}

# Team codes as Kalshi writes them (note JAC, not JAX).
NFL_TEAMS = {
    "ARI", "ATL", "BAL", "BUF", "CAR", "CHI", "CIN", "CLE",
    "DAL", "DEN", "DET", "GB", "HOU", "IND", "JAC", "KC",
    "LAC", "LAR", "LV", "MIA", "MIN", "NE", "NO", "NYG",
    "NYJ", "PHI", "PIT", "SEA", "SF", "TB", "TEN", "WAS",
}

MONTHS = {
    "JAN": 1, "FEB": 2, "MAR": 3, "APR": 4, "MAY": 5, "JUN": 6,
    "JUL": 7, "AUG": 8, "SEP": 9, "OCT": 10, "NOV": 11, "DEC": 12,
}

# Event sub_title looks like "BUF vs MIN (Nov 9)".
SUB_TITLE_RE = re.compile(r"^([A-Z]{2,3}) vs ([A-Z]{2,3}) \(")
# Game part of the event ticker looks like "26NOV09BUFMIN".
GAME_ID_RE = re.compile(r"^(\d{2})([A-Z]{3})(\d{2})")


class SnapshotError(Exception):
    """A failure that should be reported to the user without a traceback."""


def api_get(path, params):
    """GET a Kalshi public API endpoint and return the decoded JSON."""
    url = API_BASE + path + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(
        url, headers={"Accept": "application/json", "User-Agent": USER_AGENT}
    )
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as resp:
            return json.load(resp)
    except urllib.error.HTTPError as e:
        raise SnapshotError("Kalshi API returned HTTP %d for %s" % (e.code, url))
    except urllib.error.URLError as e:
        raise SnapshotError("Could not reach Kalshi API (%s)" % e.reason)
    except (ValueError, OSError) as e:
        raise SnapshotError("Bad response from Kalshi API for %s (%s)" % (url, e))


def api_get_all(path, params, key):
    """GET every page of a paginated list endpoint and return the items."""
    items = []
    cursor = ""
    while True:
        page_params = dict(params, limit=200)
        if cursor:
            page_params["cursor"] = cursor
        data = api_get(path, page_params)
        items.extend(data.get(key) or [])
        cursor = data.get("cursor") or ""
        if not cursor:
            return items


def game_date(game_id):
    """Turn "26NOV09BUFMIN" into a sortable (year, month, day) tuple."""
    m = GAME_ID_RE.match(game_id)
    if not m or m.group(2) not in MONTHS:
        return (9999, 99, 99)  # unparseable: sort last
    return (2000 + int(m.group(1)), MONTHS[m.group(2)], int(m.group(3)))


def find_next_game(team):
    """Return the game id (e.g. "26NOV09BUFMIN") of the team's next open game."""
    events = api_get_all(
        "/events", {"series_ticker": SERIES["moneyline"], "status": "open"}, "events"
    )
    prefix = SERIES["moneyline"] + "-"
    games = []
    for event in events:
        m = SUB_TITLE_RE.match(event.get("sub_title") or "")
        ticker = event.get("event_ticker") or ""
        # Match exact team codes; a substring check on the ticker would match
        # "NO" inside every "NOV" date.
        if m and team in (m.group(1), m.group(2)) and ticker.startswith(prefix):
            games.append(ticker[len(prefix):])
    if not games:
        raise SnapshotError("No open Kalshi NFL game found for %s." % team)
    return min(games, key=game_date)


def to_cents(dollars):
    """Convert a Kalshi dollar string like "0.3800" to integer cents (38)."""
    if dollars is None or dollars == "":
        return ""
    try:
        cents = Decimal(str(dollars)) * 100
    except InvalidOperation:
        raise SnapshotError("Unexpected price value from Kalshi: %r" % (dollars,))
    if cents != cents.to_integral_value():
        raise SnapshotError("Price %r is not a whole number of cents" % (dollars,))
    return int(cents)


def price_cents(market, name):
    """Read a price in cents, preferring *_dollars and falling back to old int fields."""
    dollars = market.get(name + "_dollars")
    if dollars not in (None, ""):
        return to_cents(dollars)
    legacy = market.get(name)
    return legacy if isinstance(legacy, int) else ""


def volume(market):
    """Contracts traded. Kalshi now reports fractional contracts as a string."""
    if market.get("volume_fp") not in (None, ""):
        return market["volume_fp"]
    legacy = market.get("volume")
    return legacy if legacy is not None else ""


def build_rows(game_id, timestamp):
    rows = []
    for market_type, series in SERIES.items():
        event_ticker = series + "-" + game_id
        markets = api_get_all("/markets", {"event_ticker": event_ticker}, "markets")
        if not markets:
            print("warning: no %s markets found for %s" % (market_type, event_ticker),
                  file=sys.stderr)
            continue
        for market in markets:
            rows.append({
                "timestamp": timestamp,
                "event_ticker": event_ticker,
                "market_ticker": market.get("ticker", ""),
                "market_type": market_type,
                "label": market.get("yes_sub_title") or market.get("title") or "",
                "yes_bid": price_cents(market, "yes_bid"),
                "yes_ask": price_cents(market, "yes_ask"),
                "last": price_cents(market, "last_price"),
                "volume": volume(market),
            })
    type_order = list(SERIES)
    rows.sort(key=lambda r: (type_order.index(r["market_type"]), r["market_ticker"]))
    return rows


def append_rows(rows):
    os.makedirs(DATA_DIR, exist_ok=True)
    write_header = not os.path.exists(CSV_PATH) or os.path.getsize(CSV_PATH) == 0
    with open(CSV_PATH, "a", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=CSV_COLUMNS)
        if write_header:
            writer.writeheader()
        writer.writerows(rows)


def main(argv):
    if len(argv) != 2:
        print("usage: python3 snapshot.py TEAM   (e.g. BUF)", file=sys.stderr)
        return 2
    team = argv[1].strip().upper()
    if team not in NFL_TEAMS:
        print("error: unknown team code %r. Valid codes: %s"
              % (argv[1], ", ".join(sorted(NFL_TEAMS))), file=sys.stderr)
        return 2

    timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    try:
        game_id = find_next_game(team)
        rows = build_rows(game_id, timestamp)
    except SnapshotError as e:
        print("error: %s\nNothing was written." % e, file=sys.stderr)
        return 1
    if not rows:
        print("error: no markets found for game %s. Nothing was written." % game_id,
              file=sys.stderr)
        return 1

    append_rows(rows)
    counts = {t: sum(1 for r in rows if r["market_type"] == t) for t in SERIES}
    print("%s: wrote %d rows for %s (%s) to %s" % (
        timestamp, len(rows), game_id,
        ", ".join("%d %s" % (n, t) for t, n in counts.items()),
        os.path.relpath(CSV_PATH),
    ))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
