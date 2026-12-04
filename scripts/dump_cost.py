#!/usr/bin/env python3
"""
dump_cost.py — measure what a large sell into a thin Solana pool actually cost the seller.

Feeds the Fair-Exit Desk case studies. Uses the CoinGecko Pro API (Analyst plan).

Usage:
  Set CG_API_KEY in the gitignored .env file.
  python3 dump_cost.py ansem
  python3 dump_cost.py whitewhale
  python3 dump_cost.py bonk
  python3 dump_cost.py custom --pool <POOL_ADDRESS> --start 2026-11-24T09:00 --end 2026-11-24T12:00 [--seller <WALLET>]

What it does:
  1. Finds the token's main Solana pool (or uses --pool).
  2. Pulls 1-minute OHLCV around the event: price just before, lowest price after, recovery.
  3. Pulls trades in the window (works for events within the trades endpoint's history range;
     older events fall back to OHLCV only). Groups sells by wallet, finds the big seller(s).
  4. For the big seller: tokens sold, USD received, VWAP vs pre-sell price
     -> loss vs pre-event value = tokens_sold * pre_price - usd_received.
  5. Writes cases/<name>.json for the README and the demo.

"""
import argparse, json, os, sys, time, datetime as dt
from collections import defaultdict
import urllib.request, urllib.parse

BASE = "https://pro-api.coingecko.com/api/v3"
def _load_dotenv(path=".env"):
    """Read CG_API_KEY from a local .env if it isn't already set. Never prints it."""
    if os.environ.get("CG_API_KEY") or not os.path.exists(path):
        return
    for line in open(path, encoding="utf-8-sig"):
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.strip().split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_dotenv()
KEY = os.environ.get("CG_API_KEY")

CASES = {
    # name: (search query, event start UTC, event end UTC, note)
    "ansem": ("ANSEM", "2026-11-24T08:00", "2026-11-24T14:00",
              "Hacked holder wallet liquidated into the pool; token fell ~54-60% within about an hour."),
    "whitewhale": ("WHITEWHALE", "2026-01-19T00:00", "2026-01-20T00:00",
                   "Three large holders sold ~48M tokens (~$1.3-1.6M); price fell ~60% in under five minutes."),
    "bonk": ("BONK", "2026-07-06T06:00", "2026-07-07T18:00",
             "BonkDAO treasury drained (~4.4T BONK, ~$20M) and sold; deep liquidity, price fell only ~7-10%. Control case."),
}


def get(path, params=None):
    if not KEY:
        sys.exit("Set CG_API_KEY in your environment (do not hard-code it).")
    url = BASE + path + ("?" + urllib.parse.urlencode(params) if params else "")
    req = urllib.request.Request(url, headers={"x-cg-pro-api-key": KEY, "accept": "application/json"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(2 * (attempt + 1)); continue
            raise SystemExit(f"HTTP {e.code} on {path}: {e.read()[:300]!r}")
    raise SystemExit("Rate limited repeatedly; try again later.")


def ts(s):
    return int(dt.datetime.fromisoformat(s).replace(tzinfo=dt.timezone.utc).timestamp())


def find_pool(query, list_only=False):
    """List candidate pools. Never trust the biggest 'reserve' blindly: copycats can fake it.
    Pick by real trading volume, and let the user override with --pool."""
    data = get("/onchain/search/pools", {"query": query, "network": "solana"})["data"]
    if not data:
        sys.exit(f"No Solana pool found for {query}")
    def vol(p):
        v = p["attributes"].get("volume_usd") or {}
        return float(v.get("h24") or 0)
    rows = []
    for p in data:
        a = p["attributes"]
        mint = p["relationships"]["base_token"]["data"]["id"].split("_", 1)[1]
        dex = p["relationships"].get("dex", {}).get("data", {}).get("id", "?")
        rows.append((p, a, mint, dex))
    rows.sort(key=lambda r: vol(r[0]), reverse=True)
    print(f"\nCandidate pools for '{query}' (sorted by 24h volume):")
    for i, (p, a, mint, dex) in enumerate(rows[:10]):
        print(f" [{i}] {a['name']:<28} dex={dex:<14} reserve=${float(a.get('reserve_in_usd') or 0):>14,.0f} "
              f"vol24h=${vol(p):>12,.0f}  created={str(a.get('pool_created_at'))[:10]}  mint={mint}  pool={a['address']}")
    if list_only:
        sys.exit("\nRe-run with --pool <pool address> for the real token's pool.")
    p, a, mint, dex = rows[0]
    print(f"\nUsing [0]: {a['name']} {a['address']}  (override with --pool if this is the wrong token)\n")
    return a["address"]


def ohlcv(pool, start, end):
    """1-minute candles covering [start, end]."""
    out, before = [], end
    while before >= start:
        r = get(f"/onchain/networks/solana/pools/{pool}/ohlcv/minute",
                {"aggregate": 1, "before_timestamp": before, "limit": 1000, "currency": "usd"})
        rows = r["data"]["attributes"]["ohlcv_list"]  # [ts, o, h, l, c, v]
        if not rows:
            break
        out += [x for x in rows if x[0] >= start]
        before = min(x[0] for x in rows) - 1
        if len(rows) < 1000:
            break
    return sorted({x[0]: x for x in out}.values())


def base_mint(pool):
    r = get(f"/onchain/networks/solana/pools/{pool}")
    bid = r["data"]["relationships"]["base_token"]["data"]["id"]  # "solana_<mint>"
    return bid.split("_", 1)[1]


def trades(pool, start, end):
    """Historical trades via /trades/range (from/to inclusive, max 30 days apart, cursor pagination)."""
    rows, cursor = [], None
    seen_cursors = set()
    while True:
        params = {"from": start, "to": end}
        if cursor is not None:
            params["cursor"] = cursor
        try:
            r = get(f"/onchain/networks/solana/pools/{pool}/trades/range", params)
        except SystemExit as e:
            print(f"  trades unavailable for this window ({e}); using OHLCV only")
            return []
        rows += r.get("data", [])
        print(f"  trades fetched: {len(rows)}", flush=True)
        cursor = r["meta"]["next_cursor"]
        if cursor is None:
            break
        if cursor in seen_cursors:
            sys.exit("Trade pagination returned a repeated cursor; incomplete trade history.")
        seen_cursors.add(cursor)
    return [t["attributes"] for t in rows]


def analyse(name, pool, start, end, seller=None, note=""):
    s, e = ts(start), ts(end)
    print("Fetching 1-minute candles...", flush=True)
    candles = ohlcv(pool, s - 3600, e + 6 * 3600)  # 1h before, 6h after
    print(f"  candles: {len(candles)}. Fetching trades...", flush=True)
    if not candles:
        sys.exit("No OHLCV returned for that window.")
    pre = [c for c in candles if c[0] < s]
    pre_price = pre[-1][4] if pre else candles[0][1]
    during = [c for c in candles if s <= c[0] <= e]
    low = min(c[3] for c in during) if during else None
    after = [c for c in candles if c[0] > e]
    close_6h = after[-1][4] if after else None

    result = {
        "case": name, "pool": pool, "window_utc": [start, end], "note": note,
        "pre_event_price_usd": pre_price,
        "lowest_price_in_window_usd": low,
        "max_drawdown_pct": round((low / pre_price - 1) * 100, 1) if low else None,
        "price_6h_after_usd": close_6h,
        "volume_in_window_usd": round(sum(c[5] for c in during), 2),
    }

    tr = trades(pool, s, e)
    if tr:
        mint = base_mint(pool)
        result["token_mint"] = mint
        by_wallet = defaultdict(lambda: {"tokens": 0.0, "usd": 0.0, "n": 0})
        for t in tr:
            # a sell of the target token = the token is what the wallet gave up
            if t.get("from_token_address") != mint or t.get("is_anomalous"):
                continue
            w = t.get("tx_from_address")
            by_wallet[w]["tokens"] += float(t.get("from_token_amount") or 0)
            by_wallet[w]["usd"] += float(t.get("volume_in_usd") or 0)
            by_wallet[w]["n"] += 1
        ranked = sorted(by_wallet.items(), key=lambda kv: kv[1]["usd"], reverse=True)
        targets = [(seller, by_wallet[seller])] if seller else ranked[:3]
        sellers = []
        for w, v in targets:
            if not v["tokens"]:
                continue
            vwap = v["usd"] / v["tokens"]
            fair = v["tokens"] * pre_price
            sellers.append({
                "wallet": w, "sell_trades": v["n"], "tokens_sold": v["tokens"],
                "usd_received": round(v["usd"], 2),
                "vwap_usd": vwap,
                "value_at_pre_event_price_usd": round(fair, 2),
                "slippage_cost_usd": round(fair - v["usd"], 2),
                "slippage_cost_pct": round((1 - vwap / pre_price) * 100, 1),
            })
        result["top_sellers"] = sellers

    os.makedirs("cases", exist_ok=True)
    with open(f"cases/{name}.json", "w") as f:
        json.dump(result, f, indent=2)
    print(json.dumps(result, indent=2))
    print("\nData: CoinGecko API (GeckoTerminal onchain data). Attribution required where shown.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("case", choices=list(CASES) + ["custom"])
    ap.add_argument("--pool"); ap.add_argument("--start"); ap.add_argument("--end"); ap.add_argument("--seller")
    ap.add_argument("--list", action="store_true", help="only list candidate pools, then stop")
    a = ap.parse_args()
    if a.list and a.case != "custom":
        find_pool(CASES[a.case][0], list_only=True)
    if a.case == "custom":
        if not (a.pool and a.start and a.end):
            sys.exit("custom needs --pool --start --end")
        analyse("custom", a.pool, a.start, a.end, a.seller)
    else:
        q, start, end, note = CASES[a.case]
        pool = a.pool or find_pool(q)
        analyse(a.case, pool, a.start or start, a.end or end, a.seller, note)


if __name__ == "__main__":
    main()
