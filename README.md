# Fair-Exit Desk

A large holder can use Fair-Exit Desk to compare a direct pool sale with a sealed-bid, uniform-price auction. The Depth engine estimates how many dollars a block would fetch across the admitted Solana pools. This estimate provides the auction reserve benchmark. The case studies document how large the difference between a quoted price and sale proceeds can be.

## Judge quickstart

Install Node 20.19+ and pnpm 10.32.1. From a fresh clone run these commands in any terminal.

```sh
pnpm install --frozen-lockfile
pnpm demo --judge
pnpm web
```

Judge mode generates a disposable wallet and requests devnet SOL. If the public faucet declines, fund the printed address at [the Solana faucet](https://faucet.solana.com) and repeat the second command in the same folder. The run creates a private test market, mints six-decimal test USDC and runs all five bidders. Signing files stay under the ignored .local directory.

The demo creates two test mints, a funded pool and five bidders. It moves the pool outside its posted band, resumes the paused lot after restoring the pool, clears and settles. It prints explorer links and saves the exact report bytes in `.local/reports/`. Open the printed certificate URL after starting the web server. Anyone can inspect an existing settlement in the web desk without a signer or CoinGecko key. [Verified demo settlement](https://explorer.solana.com/tx/4ur91RWefzb1vJGMYYSrriQBH2M7dYC7gGc5ECCruv1XhEmfPwE8JTwedYtyc8yse6ePR4geFFS1AinAbPdCnkKj?cluster=devnet)

## Run the Depth engine

Use Windows with Node 20.19+ and pnpm. Copy the environment template, then fill in the Pro key in the ignored `.env` file. An optional `SOLANA_RPC_URL` selects a mainnet RPC. With that field empty the engine uses the public mainnet endpoint.

```powershell
Copy-Item .env.example .env
pnpm install --frozen-lockfile
pnpm depth 9cRCn9rGT8V2imeM2BaKs13yhMEais3ruM3rPvTGpump
pnpm depth DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263
pnpm api
```

The optional CLI amount is in whole tokens. With no amount the reserve uses the token equivalent of $100,000 at the reference TWAP. Every curve includes $1,000, $10,000, $100,000 and $1 million. The first request walks every indexed pool page and may take several minutes.

Fastify binds to loopback on port 8787. Use `GET /depth/:mint`, `GET /health/:mint` and `GET /reserve/:mint?amount=1000`. The Python case collector uses the same local proxy. Run `pnpm check` and `pnpm test` for strict TypeScript and the offline HTTP, RPC and pricing tests.

## Pricing

```mermaid
flowchart LR
  UI[Web desk] --> API[Fastify pricing API]
  CLI[Depth CLI] --> API
  API --> Engine[Depth engine]
  Engine --> CG[CoinGecko Pro]
  Engine --> RPC[Mainnet pool RPC]
  Keeper[Keeper] --> Feed[Devnet Depth feed]
  Pool[Devnet test pool] --> Feed
  UI --> Auction[Devnet auction]
  Auction -->|CPI check| Feed
  Auction -->|settle| Certificate[Lot hash and SPL Memo]
```

Pool discovery follows mint relationships. Admission examines pool age, GeckoTerminal score, reserve versus volume, anomalous trades in the last hour and liquidity removals in the last day. Live or unknown authorities appear as flags. Pools must pay out SOL, USDC or USDT for a supported USD conversion. The model combines constant-product vaults with bounded tick ranges from Whirlpool and Raydium CLMM and discrete Meteora DLMM bins. Each traversal includes its observation slot. The optimizer equates marginal proceeds across the venues it uses. Outputs are indicative USD conversions of the quote assets before network costs.

The reference is the mean close across 30 consecutive completed one-minute candles in USD from the highest-volume admitted pool with complete recent data. Health compares recent hourly volume to the preceding 23-hour average and assesses withdrawal velocity and the reserve trend implied by net LP flows. Unavailable inputs produce missing values or explicit pool rejections.

CoinGecko Pro requests use `https://pro-api.coingecko.com/api/v3` and the `x-cg-pro-api-key` header. In this table `N` is `/onchain/networks/solana`. The API and the keeper own the server-side client.

| CoinGecko Pro GET path | Purpose |
| --- | --- |
| `/onchain/search/pools` | Discover case candidates by name |
| `N/tokens/{mint}/pools` | Page through pairs and check the base and quote token relationships against the requested mint |
| `N/pools/{pool}` | Inspect pool metadata and pair identities |
| `N/pools/{pool}/ohlcv/minute` | Read `ohlcv_list` for the TWAP and case-window drawdown |
| `N/pools/{pool}/trades/range` | Pass `from`, `to` and successive cursors. Count `is_anomalous` with `include_anomalous=true` |
| `N/tokens/{mint}/info` | Read `gt_score`, `mint_authority`, `freeze_authority` and `holders.distribution_percentage.top_10` when available |
| `N/pools/{pool}/liquidity_events` | Page through LP events and filter the last 24 hours using `block_timestamp`, `kind` and `volume_in_usd` |

Data: CoinGecko. Trade and liquidity-event pagination follow `meta.next_cursor` to null. Liquidity events do not take the trade endpoint's time-range parameters. Some pools return HTTP 400 for liquidity events. Coverage and rejection reasons record which inputs were available.

**Licence and onchain storage.** CoinGecko reference prices, OHLCV and raw market observations stay offchain. The feed stores the pool-derived spot, bands, depth buckets, health and input hashes. The auction records its reserve, dump-value hint and settlement hash.

## Cases

The top seller is the wallet with the highest recorded USD proceeds from selling the token in the listed pool and window. Loss is the value of its tokens at the pre-event price minus its actual proceeds. A negative loss means the wallet received more than that benchmark.

| Case | Solana pool | Window (UTC) | Pre-event price (USD/token) | Lowest price (USD/token) | Drawdown from pre-event price | Top seller tokens sold | USD received | Loss vs. pre-event value (USD) | Loss (%) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [ANSEM](cases/ansem.json) | `FnzKY6x7entQ1eR3D225dQyT7ybfka4PskBMQhb8L3CC` | 24 Nov 2026 10:00 – 12:00 | 0.02004565 | 0.01362749 | -32.0% | 6,120,458.90 | 121,305.13 | 1,383.47 | 1.1% |
| [WhiteWhale](cases/whitewhale.json) | `4qxSqMh6iEdbdvtMp8r5MK2psAGKNk57PfGeVo2VhczQ` | 19 Jan 2026 18:00 – 20 Jan 2026 06:00 | 0.03843164 | 0.03459056 | -10.0% | 2,221,458.19 | 86,085.29 | -711.01 | -0.8% |
| [BONK](cases/bonk.json) | `5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9` | 6 Jul 2026 06:00 – 7 Jul 2026 18:00 | 0.000004789703 | 0.000004067436 | -15.1% | 18,933,009,025.11 | 82,657.85 | 8,025.64 | 8.9% |

Data: CoinGecko API (GeckoTerminal)

## Caveats

- The loss includes market movement caused by other traders. These figures cannot isolate the seller's own slippage.
- The link between each top-seller wallet and the reported incident remains unverified.
- Most of the drained BONK treasury tokens were sold outside the pool shown here.

## Depth feed

| Devnet program | Program ID |
| --- | --- |
| Depth feed | [5o62YZXBhizBKaHFKzBtbFdVhZRrqpT2wLUWbwfrE4Kf](https://explorer.solana.com/address/5o62YZXBhizBKaHFKzBtbFdVhZRrqpT2wLUWbwfrE4Kf?cluster=devnet) |
| Demo constant-product pool | [5jEiy6jiQ46J58xA1JM3sE5JrAEKfgpugjMJNTEoHSK6](https://explorer.solana.com/address/5jEiy6jiQ46J58xA1JM3sE5JrAEKfgpugjMJNTEoHSK6?cluster=devnet) |
| Fair-Exit auction | [E9rRvnxncXEwwd1TZFfYyehHrzN4gAxGqkwpBDuheDnu](https://explorer.solana.com/address/E9rRvnxncXEwwd1TZFfYyehHrzN4gAxGqkwpBDuheDnu?cluster=devnet) |

The keeper's mainnet-read mode prints the observed pricing inputs and a proposed feed for each settlement mint. A proposal includes a liquidity-weighted median of onchain spots, a band, three depth buckets in token atoms, health and an inputs hash. Run `pnpm keeper --network mainnet-read <mint>` from the repo root.

The devnet demo pool escrows two SPL tokens. Its swap instruction transfers both legs and updates its constant-product reserves. The guard reads those reserves from the program-owned pool account. Raydium CLMM and Orca Whirlpool observations use their SDK layouts and active liquidity. All feed prices are Q64 quote atoms per base atom. The onchain checks require the configured pool accounts in order.

Build from the repository root in Ubuntu WSL with Anchor 0.31.1, Agave 2.2.14 and the Windows workspace dependencies installed. Use a project-specific payer in `.local/devnet-deployer.json`. The local validator funds the payer in its genesis ledger. The commands below use the tool locations on this workstation.

```bash
export PATH="$HOME/.local/share/fair-exit/bin:$HOME/.local/share/fair-exit/solana-release/bin:$HOME/.cargo/bin:$PATH"
export RUSTUP_TOOLCHAIN="$(rustup show active-toolchain | cut -d' ' -f1)"
anchor test
```

For devnet, use Agave 4.4.2 and cargo-build-sbf 4.6.0 on PATH in WSL. Run `bash scripts/build-sbf.sh` for sBPFv3 artifacts in `target/devnet`. Deploy each ELF with its matching program keypair from `target/deploy` and the project payer. Run `node tests/feed-integration.cjs --devnet` on Windows after deployment. The integration runner creates a pool, invokes the keeper, calls the guard through CPI and checks a real swap against the band. Deployment status is recorded in PROGRESS.md. [Solana devnet upgrade announcement](https://solana.com/news/solana-changelog-december-3-2026)

## Auction program

`fair_exit` escrows base tokens in a lot PDA and quote deposits in a separate SPL vault. Each of up to 22 bidders commits a SHA-256 digest of the little-endian u64 price, little-endian u64 quantity in token atoms, 32-byte salt, and bidder public key. Identical prices fill in commitment order. Every winning bid pays the lowest filled price. The seller can collect proceeds independently of when bidders claim.

The guard checks the live pool at creation and clearing. A failed risk check during the auction pauses the lot. The five-bid integration run exercises partial allocation, pause and resume, wrong salt, insufficient deposit, below-reserve cancellation, forfeiture, and protection against double settlement. Run `anchor test` locally or `node tests/feed-integration.cjs --devnet --auction` against the deployed programs with the project keeper.

## Prior art

The build brief credits the Noir Stealth Auctions design as a sealed-bid reference. Metaplex Genesis describes uniform-price bidding for token launches. Fair-Exit applies uniform clearing to a holder's secondary sale, benchmarks the reserve against an executable pool curve and checks the live pool price before clearing. The settlement memo binds those inputs to a downloadable report. [Metaplex Genesis uniform-price auction](https://www.metaplex.com/docs/smart-contracts/genesis/uniform-price-auction)

## Verification

Run `pnpm check`, `pnpm test` and `pnpm --filter @fair-exit/web build` on Windows. Run `anchor test` in WSL for the pool, feed and auction integration suites. With the project keeper and a local web server running, `node tests/browser-devnet.cjs` exercises two disposable wallets in Edge. `gitleaks detect --redact` scans the Git history. Its three fingerprint exceptions identify the historical public token-mint fields in the case files.

## Future work

Add adaptive Whirlpool and Raydium fees, Raydium limit orders and bonding-curve execution, routes from other settlement mints, transfer-hook/fee mints and capped virtual liquidity. Backtest health thresholds and compare the LP-flow reserve trend with archived reserve snapshots. The stage-by-stage implementation and deployment status is in [PROGRESS.md](PROGRESS.md).

The current onchain constant-product reader supports the demo pool. Supporting third-party constant-product markets onchain will require passing their SPL vault and fee accounts to the guard. The off-chain engine already reads those accounts. The devnet pool uses a separate demo health policy based on funded reserves and the absence of an LP withdrawal instruction.

Each new lot accepts 22 bids. With a fee payer, four feed pools and the compute-limit instruction, the legacy clear serializes to 1,207 bytes. Bid 23 would require 1,240 bytes against a 1,232-byte packet limit. Run `node scripts/clear-size.cjs` to reproduce. Devnet test mints lack CoinGecko market history. Run `pnpm api` and `pnpm web` in separate terminals to use the desk at http://localhost:3000. The case table, lot results and certificate can be viewed without connecting a wallet.

## Mainnet depth cross-check

Data: CoinGecko. Jupiter supplies the independent exact-input USDC quote. USD comparisons use the observed USDC/USD conversion. Both runs started 2026-12-06T05:54:49.000Z.

| Token | Nominal sale | Partial pool proceeds | Jupiter USD | Difference | Above 5% |
| --- | ---: | ---: | ---: | ---: | --- |
| ANSEM | $100,000 | $75,170.05 | $80,919.45 | 7.11% | Yes |
| ANSEM | $1,000,000 | $236,608.8 | $236,459.05 | 0.06% | No |
| BONK | $100,000 | $12,538.79 | $70,305.3 | 82.17% | Yes |
| BONK | $1,000,000 | $14,140.56 | $91,012.25 | 84.46% | Yes |

ANSEM admitted 2 of 2734 pools. BONK admitted 4 of 3474 pools. The API and CLI list every excluded address, its reported reserve and the reason. The two largest otherwise eligible concentrated pools per mint receive up to 12 directional arrays each. Missing 24-hour removal evidence excludes a pool even when its ticks or bins can be decoded. A large disagreement means the admitted curve omits executable routes. It is unsafe to interpret the estimate as the best market-wide exit.
