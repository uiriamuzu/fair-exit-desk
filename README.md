# Fair-Exit Desk

**Price a large Solana token sale against real pool depth, then sell it through a guarded sealed-bid auction that settles with a verifiable certificate.**

**Hosted demo (devnet):** https://uiriamuzu.github.io/fair-exit-desk-demo/ — browse a settled auction, join the live demo auction with free test USDC, and open the recorded ANSEM and BONK depth reports.

## The problem

A quoted token price is not what a large holder receives. Selling a block into thin pools moves the price against the seller, and the drop also hurts everyone else holding the token. Three Solana cases show the pattern:

| Case | Solana pool | Window (UTC) | Pre-event price (USD/token) | Lowest price (USD/token) | Drawdown from pre-event price | Top seller tokens sold | USD received | Loss vs. pre-event value (USD) | Loss (%) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [ANSEM](cases/ansem.json) | `FnzKY6x7entQ1eR3D225dQyT7ybfka4PskBMQhb8L3CC` | 24 Nov 2026 10:00 – 12:00 | 0.02004565 | 0.01362749 | -32.0% | 6,120,458.90 | 121,305.13 | 1,383.47 | 1.1% |
| [WhiteWhale](cases/whitewhale.json) | `4qxSqMh6iEdbdvtMp8r5MK2psAGKNk57PfGeVo2VhczQ` | 19 Jan 2026 18:00 – 20 Jan 2026 06:00 | 0.03843164 | 0.03459056 | -10.0% | 2,221,458.19 | 86,085.29 | -711.01 | -0.8% |
| [BONK](cases/bonk.json) | `5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9` | 6 Jul 2026 06:00 – 7 Jul 2026 18:00 | 0.000004789703 | 0.000004067436 | -15.1% | 18,933,009,025.11 | 82,657.85 | 8,025.64 | 8.9% |

Data: CoinGecko API (GeckoTerminal). The top seller is the wallet with the highest recorded USD proceeds from selling the token in the listed pool and window. Loss is the value of its tokens at the pre-event price minus its actual proceeds. Caveats are listed [below](#caveats).

Today's mainnet depth shows the same thing. Selling $1 million of ANSEM into its admitted pools returns about $236,600, and Jupiter's best route agrees within 0.06%. BONK's admitted pools return about $14,100. Jupiter reaches $91,000 through routes the desk cannot yet model. The desk flags that gap rather than hiding it ([full table](#mainnet-depth-cross-check)).

## How it works

```mermaid
flowchart LR
  subgraph Offchain
    CG[CoinGecko Pro onchain API] --> Engine[Depth engine]
    RPC[Mainnet RPC: vaults, ticks, bins] --> Engine
    Jup[Jupiter quote] --> Engine
    Engine --> API[Pricing API]
    Engine --> Keeper[Keeper]
  end
  subgraph Solana devnet
    Keeper -->|derived band, depth, health, inputs hash| Feed[Depth feed program]
    Auction[Fair-Exit auction program] -->|CPI: live pool inside band?| Feed
    Pool[Pool account] --> Feed
    Auction -->|settle + SPL Memo| Cert[Report hash]
  end
  API --> Desk[Web desk]
  Desk -->|create lot, commit, reveal, clear, claim| Auction
  Cert --> Desk
```

1. **Price the block.** The Depth engine finds every pool containing the mint. It rejects implausible or risky pools with a stated reason, then reads live vaults, ticks and bins at one slot. It splits the sale across the admitted pools where marginal proceeds are equal. The output is a proceeds curve at $1k, $10k, $100k and $1M, a suggested reserve, and an inputs hash. Each bucket is cross-checked against a Jupiter quote for the same token amount, and the desk flags any gap above 5%.
2. **Open a sealed-bid lot.** The seller escrows tokens and sets the reserve. The auction program checks the live pool against the Depth feed through CPI before accepting the lot.
3. **Bid.** Bidders escrow test USDC and commit `sha256(price, qty, salt, bidder)`, then reveal. Up to 22 bids fit one legacy clearing transaction.
4. **Guard.** If the pool moves outside the posted band during the auction, anyone can call the guard and the lot pauses. It resumes once the pool is back inside the band, and its remaining time is preserved.
5. **Clear and settle.** Every winner pays the lowest filled price, including partial fills. The seller's settlement transaction stores the SHA-256 of the report JSON on the lot and in an SPL Memo. Anyone can download the report and verify it in the browser.

The **Depth feed** is reusable infrastructure. Any Solana program can CPI into it to ask whether a pool price sits inside a keeper-posted risk band with fresh depth and health.

## Quickstart (judge mode, devnet, no secrets)

Requires Node 20.19+, Git and pnpm 10 (`corepack enable` installs pnpm). These commands work the same in bash, zsh, PowerShell and cmd:

```sh
git clone <repository-url> fair-exit-desk
cd fair-exit-desk
pnpm install --frozen-lockfile
pnpm demo --judge
pnpm web
```

`pnpm demo --judge` creates a disposable keypair under the ignored `.local/` folder and requests devnet SOL, with retries. If the public faucet refuses, it prints the wallet address. Fund it at https://faucet.solana.com and run `pnpm demo --judge` again to resume with the same wallet. The run mints a test token and test USDC, creates a pool, feed and five bidders, and then:

- moves the pool outside its band so the guard pauses the lot,
- restores the pool and resumes,
- clears and settles the lot,
- prints explorer links for every step and a certificate path.

`pnpm web` serves the desk at http://localhost:3000. Open the printed certificate path there to verify the report hash.

Live mainnet pricing is optional and needs a CoinGecko Pro key. Copy `.env.example` to `.env`, set `CG_API_KEY` (and optionally `SOLANA_RPC_URL`), then run `pnpm api` alongside `pnpm web`, or use the CLI directly:

```sh
pnpm depth 9cRCn9rGT8V2imeM2BaKs13yhMEais3ruM3rPvTGpump
pnpm depth DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263
```

The key is read only by the API process and is never sent to the browser. A cold lookup pages through every pool and can take several minutes. The API listens on loopback port 8787 with `GET /depth/:mint`, `GET /health/:mint` and `GET /reserve/:mint?amount=1000`.

## CoinGecko endpoints and why

All requests go to `https://pro-api.coingecko.com/api/v3` with the `x-cg-pro-api-key` header, from the API and keeper only. `N` is `/onchain/networks/solana`.

| Endpoint | Why we call it |
| --- | --- |
| `N/tokens/{mint}/pools` | Discover every pool holding the mint. Base and quote token relationships are matched to the mint, which removes same-name copycats. |
| `N/pools/{pool}` | Pool metadata, DEX, reported reserve and pair identities for admission |
| `N/pools/{pool}/ohlcv/minute` | 30 completed one-minute closes for the reference TWAP. The case studies also use these candles for drawdowns. |
| `N/pools/{pool}/trades/range` | Recent trades with `include_anomalous=true` to measure the anomalous-trade share, plus case-study seller attribution |
| `N/pools/{pool}/liquidity_events` | LP additions and removals in the last 24 hours. A pool without this evidence is rejected. |
| `N/tokens/{mint}/info` | GT score, mint and freeze authorities, and top-10 holder concentration for the risk card |
| `/onchain/search/pools` | Case-study candidate discovery by name |

The data decides which pools are trustworthy and what reference price applies. Executable depth always comes from onchain state.

## Solana programs (devnet)

| Program | ID |
| --- | --- |
| Depth feed | [`5o62YZXBhizBKaHFKzBtbFdVhZRrqpT2wLUWbwfrE4Kf`](https://explorer.solana.com/address/5o62YZXBhizBKaHFKzBtbFdVhZRrqpT2wLUWbwfrE4Kf?cluster=devnet) |
| Fair-Exit auction | [`E9rRvnxncXEwwd1TZFfYyehHrzN4gAxGqkwpBDuheDnu`](https://explorer.solana.com/address/E9rRvnxncXEwwd1TZFfYyehHrzN4gAxGqkwpBDuheDnu?cluster=devnet) |
| Demo pool and test-USDC faucet | [`5jEiy6jiQ46J58xA1JM3sE5JrAEKfgpugjMJNTEoHSK6`](https://explorer.solana.com/address/5jEiy6jiQ46J58xA1JM3sE5JrAEKfgpugjMJNTEoHSK6?cluster=devnet) |

- **Depth feed** stores, per mint, a Q64 spot, a risk band, depth at 1%, 2% and 5% slippage, health and an inputs hash. Its `check_price` CPI reads the live pool account and fails or reports when the price is outside the band or the feed is stale. It decodes the demo constant-product pool, Raydium CLMM and Orca Whirlpool layouts.
- **Fair-Exit auction** handles lot escrow, salted commit and reveal, uniform-price clearing with partial fills and forfeit of unrevealed deposits, guard pause and resume, and settlement with the report hash. `MAX_BIDS = 22` is enforced in `commit_bid`. 22 bids with four feed pools serialize to 1,207 bytes, and 23 would need 1,240 bytes against the 1,232-byte legacy limit (`node scripts/clear-size.cjs`).
- **Demo pool** is a real SPL constant-product pool used to move the price in the demo. It also provides a once-per-wallet `claim_test_quote` faucet for a mint that has opted in by assigning its mint authority to the faucet PDA.

Settled example: lot [`AbVhUN4Yt9aUqCrsqQ8wGXSTG58RAtsW14JNNWAFDbCc`](https://explorer.solana.com/address/AbVhUN4Yt9aUqCrsqQ8wGXSTG58RAtsW14JNNWAFDbCc?cluster=devnet) ([certificate](https://uiriamuzu.github.io/fair-exit-desk-demo/view-certificate/?lot=AbVhUN4Yt9aUqCrsqQ8wGXSTG58RAtsW14JNNWAFDbCc)).

## Mainnet depth cross-check

Data: CoinGecko. Snapshot 2026-12-06 05:54:49 UTC. Jupiter supplies an independent exact-input USDC quote for the same token amount.

| Token | Nominal sale | Admitted-pool proceeds | Jupiter USD | Difference | Above 5% |
| --- | ---: | ---: | ---: | ---: | --- |
| ANSEM | $100,000 | $75,170.05 | $80,919.45 | 7.11% | Yes |
| ANSEM | $1,000,000 | $236,608.80 | $236,459.05 | 0.06% | No |
| BONK | $100,000 | $12,538.79 | $70,305.30 | 82.17% | Yes |
| BONK | $1,000,000 | $14,140.56 | $91,012.25 | 84.46% | Yes |

ANSEM admitted 2 of 2,734 pools and BONK admitted 4 of 3,474. Both reports are labelled **partial depth**. The engine walks ticks and bins for Orca Whirlpool, Raydium CLMM and Meteora DLMM, taking each token's top two concentrated pools and up to 12 tick or bin arrays per direction. A concentrated pool still has to pass admission, so missing 24-hour liquidity-event evidence excludes it even when its ticks decode. In these snapshots no concentrated pool passed. The desk lists every excluded pool with its reported reserve and reason. A large disagreement with Jupiter means routes are missing from the model, so the estimate is not the best market-wide exit. Run the two `pnpm depth` commands above for fresh numbers.

## Tests

```sh
pnpm check    # strict TypeScript across packages and the web app
pnpm test     # 22 offline Vitest checks
```

`pnpm test` covers the CoinGecko client, depth curve and optimal split, and concentrated-liquidity maths. The concentrated tests check Whirlpool and Raydium ladders against closed-form CLMM swaps and a Meteora bin against the SDK quote. The suite also covers the Jupiter cross-check, keeper feed encoding, judge-mode funding and retry, and the transaction-size bid cap.

Integration and browser checks need network access:

| Command | What it checks |
| --- | --- |
| `pnpm demo --judge` | The full devnet lifecycle with a disposable wallet, and verifies the settlement hash and memo |
| `node tests/feed-integration.cjs --devnet --bid-cap` | 22 commitments accepted and the 23rd rejected onchain with `BidLimit`. Needs a funded keeper. |
| `pnpm desk:export` then `pnpm test:desk [url]` | Headless Edge (or `DESK_BROWSER_CHANNEL=chrome`) against the static or hosted desk: recorded report, chart, error state, certificate verification, live lot risk card, cases and phone width |
| `node tests/browser-devnet.cjs` | Seller and bidder flows with two disposable wallets against a running `pnpm web` |
| `anchor test` | Local-validator suites for the feed, guard and auction (Anchor 0.31.1, in Linux or WSL) |

Building the programs for devnet requires Agave 4.4 and `bash scripts/build-sbf.sh`. Deployment notes are in [DEPLOY.md](DEPLOY.md).

## Prior art and what is new

- **Noir Stealth Auctions design**: the sealed-bid, commit-then-reveal reference credited in the build brief.
- **Metaplex Genesis launch auctions** ([uniform-price auction](https://www.metaplex.com/docs/smart-contracts/genesis/uniform-price-auction)): uniform-price bidding for primary token launches.

Fair-Exit applies uniform clearing to a holder's **secondary** sale and sets the reserve from an executable pool curve, not a quoted price. It checks the **live pool** against a reusable onchain Depth feed before accepting and clearing the lot, and pauses if the market moves. The settlement memo binds the pricing inputs and results to a downloadable, verifiable report.

## Licence and data use

CoinGecko reference prices, OHLCV and raw market observations stay offchain, and every data panel carries "Data: CoinGecko". Onchain accounts hold only values derived from pool state: feed spot, bands, depth buckets, health and input hashes. The auction stores its reserve, dump-value hint and report hash. The API key lives only in the ignored `.env` and is used server-side. Git history was scanned with Gitleaks and an exact-key search (`node scripts/audit-history.mjs`).

## Caveats

- Case-study losses include market movement caused by other traders. These figures cannot isolate the seller's own slippage.
- The link between each top-seller wallet and the reported incident remains unverified.
- Most of the drained BONK treasury tokens were sold outside the pool shown here.
- Depth covers admitted pools only (partial depth). Pump.fun and other bonding curves, unsupported DEXs, and quote assets other than SOL, USDC and USDT are excluded and listed.
- Devnet test tokens have no CoinGecko market data, so lot pages show the feed's onchain values and label CoinGecko inputs as missing.
- The onchain guard reads the demo pool, Raydium CLMM and Whirlpool accounts. Third-party constant-product vaults are read offchain only.
- Browser wallet flows were tested with disposable Wallet Standard signers. Phantom, Solflare and Backpack prompts were not tested individually.

## Future work

- Adaptive Whirlpool and dynamic Raydium fees, Raydium limit-order ticks, bonding-curve execution and two-leg routes from other quote mints, to close the gap with Jupiter
- Archived reserve snapshots to backtest health thresholds
- Onchain decoding of third-party constant-product vaults in the guard
- Address lookup tables to lift the 22-bid cap
- Mainnet deployment with an audited program and a decentralised keeper set

Build history and evidence for each stage are in [PROGRESS.md](PROGRESS.md). Design decisions are in [DECISIONS.md](DECISIONS.md).
