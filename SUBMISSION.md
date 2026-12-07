# Superteam submission answers

Ready to paste. Links: hosted desk https://uiriamuzu.github.io/fair-exit-desk/ · source https://github.com/uiriamuzu/fair-exit-desk · devnet programs are listed in [README](README.md#solana-programs-devnet).

## Project name and one-line pitch

**Fair-Exit Desk**: price a large Solana token sale against real pool depth, then sell it through a guarded sealed-bid auction that settles with a verifiable certificate.

## What role does CoinGecko API play?

CoinGecko's onchain (GeckoTerminal) Pro API decides which liquidity is real and what price is fair. For a mint, the desk:

- reads `/onchain/networks/solana/tokens/{mint}/pools`, ranked by 24h volume and liquidity, to find the active pools. It matches base and quote token relationships to the mint, which removes same-name copycats.
- uses `/pools/{pool}` for DEX, reserve and pair identity.
- uses `/pools/{pool}/trades/range` with `include_anomalous=true` to measure suspicious trading.
- uses `/pools/{pool}/liquidity_events` to detect LP withdrawals in the last 24 hours.
- uses `/tokens/{mint}/info` for GT score, mint and freeze authorities and top-10 holder concentration.
- uses `/pools/{pool}/ohlcv/hour` for the hourly volatility behind the sell plan's price risk.
- uses `/pools/{pool}/ohlcv/minute` for a 30-minute TWAP reference price, falling back to the busiest pool's current price (labelled) for quiet tokens.
- uses `/onchain/simple/networks/solana/token_price` for the USDC/USD rate, and `/coins/markets`, `/coins/{id}` and `/onchain/networks/solana/trending_pools` to choose the tokens in the hosted snapshot.

Each pool is admitted or rejected with a stated reason, and the seller sees every one. The desk then reads the admitted pools' vaults, ticks and bins onchain to build an executable proceeds curve, and quotes Jupiter for the same token amount. The headline is the better of the two (what a seller would really get by dumping), the report shows how much of it the audited pools explain, and the auction reserve is set to beat it. A sell plan then compares dumping now with selling in chunks over 24 hours (each chunk quoted at its own size, with price risk from hourly candles and each chunk's share of hourly DEX volume) and with the auction. For $100k of ANSEM on 7 December: dump $82,200; 24 hourly sales about $98,200 with ±5.4% price risk; auction at least $82,200 or no sale. A scheduled GitHub Actions job runs this for 15 long-tail tokens every six hours with the key held as a repository secret, so the hosted desk shows fresh numbers without exposing the key. On 6 December 2026, a $1M sale lost 75% for ANSEM, 68% for GIGA and 88% for BONK. The same endpoints power the three case studies (ANSEM, WhiteWhale and BONK) that measure what large sellers actually received. A keeper turns the inputs into a derived risk band, depth buckets, health and an inputs hash for the onchain Depth feed. Raw CoinGecko prices never go onchain, and every data panel shows "Data provided by CoinGecko".

## How does your project use Solana?

Three Anchor programs run on devnet:

1. **Depth feed** (`5o62YZXBhizBKaHFKzBtbFdVhZRrqpT2wLUWbwfrE4Kf`) holds, per mint, a keeper-posted price band, depth at 1%, 2% and 5% slippage, health and an inputs hash. Any program can CPI into `check_price` or `price_status`. It reads the live pool account (the demo constant-product pool, Raydium CLMM or Orca Whirlpool) and refuses a price outside the band or a stale feed. This part is reusable infrastructure.
2. **Fair-Exit auction** (`E9rRvnxncXEwwd1TZFfYyehHrzN4gAxGqkwpBDuheDnu`) escrows the seller's tokens and bidders' USDC deposits in PDAs. It runs salted commit-reveal bidding (up to 22 bids, the most that fit one legacy clearing transaction, enforced onchain) and checks the live pool through the Depth feed at creation and clearing. If the pool leaves its band, anyone can call the guard to pause the lot. It resumes with its remaining time preserved once the pool is back inside the band. Clearing is uniform-price with partial fills. Settlement writes the SHA-256 of the result report to the lot account and an SPL Memo, so anyone can verify the downloadable certificate.
3. **Demo pool** (`5jEiy6jiQ46J58xA1JM3sE5JrAEKfgpugjMJNTEoHSK6`) is a real SPL constant-product pool used to move the price in the demo. It also provides a once-per-wallet test-USDC faucet so judges can join the live auction with their own wallet.

`pnpm demo --judge` runs the whole lifecycle with a throwaway wallet and no secrets: create, bid, guard pause, resume, clear, settle and certificate.

## API feedback

1. **Copycat pools with implausible reserves rank at the top of search.** On 6 December 2026, `/onchain/search/pools?query=ANSEM&network=solana` returned two "ANSEM / USDC" pools near the top. `wq7umNh9…` (base mint `57mvFBEuVT7nukF9fEesWdu9QndP4QTJDsPBYzFxZVY4`) reported `reserve_in_usd` of about $260.9 million, and `BRZVcXFZ…` (base mint `GvmPaRxZRRZobbjU41tas3uLXbnB2d98fWEZ54Wa3JJp`) reported about $316.1 million. Each showed under $200k of 24-hour volume. The real ANSEM's (`9cRCn9rGT8V2imeM2BaKs13yhMEais3ruM3rPvTGpump`) largest pool reported about $657k. Neither copycat contains the real mint. A naive integration that sums reserves by name would overstate depth by roughly 900 times. A reserve-plausibility flag, or a `verified_base_token` field, in search and pool responses would prevent this. We now join both token relationships to the requested mint and reject reserves that are implausible relative to volume.
2. **`liquidity_events` coverage is ambiguous.** For some otherwise discoverable pools the endpoint returns HTTP 400. An explicit coverage field (indexed since, or not supported for this DEX, with a reason) would let us tell "no removals in 24 hours" apart from "unknown". Currently we must reject such pools, which excluded pools such as the $173k Bonk/SOL pool from our BONK case study (`5zpyutJu…`).
3. **The time-range parameters are inconsistent.** `trades/range` takes `from` and `to`, but `liquidity_events` does not, so we page through `meta.next_cursor` and filter by `block_timestamp` ourselves. Matching time-range parameters would cut requests for active pools.
4. **Token pool listings are very long for popular mints.** BONK has about 3,500 pools, most of them dust or bonding-curve pairs. Sorting by `h24_volume_usd_liquidity_desc` and reading five pages cut our cold lookups from several minutes to about 30 seconds, but a server-side `min_reserve_usd` or `dex` filter on `tokens/{mint}/pools` would let us read the full long tail without guessing a page cap.
