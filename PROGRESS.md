# Build progress

## Stage 1 — passed

The API, CLI, three TypeScript packages and saved Python case collector are runnable. Strict type checking and all nine Vitest tests passed on Windows. Live CLI runs on 4 December 2026 used the seven documented CoinGecko operations and mainnet RPC. Each estimate covers the admitted constant-product venues only.

| Mint | Snapshot UTC | Admitted / evaluated | Nominal sell (USD) | Estimated proceeds (USD) | Slippage vs TWAP |
| --- | --- | ---: | ---: | ---: | ---: |
| ANSEM | 22:31:42 | 2 / 2,724 | 100,000 | 76,068.16 | 23.93% |
| ANSEM | 22:31:42 | 2 / 2,724 | 1,000,000 | 248,087.74 | 75.19% |
| BONK | 22:30:13 | 5 / 3,466 | 100,000 | 12,968.27 | 87.03% |
| BONK | 22:30:13 | 5 / 3,466 | 1,000,000 | 14,701.02 | 98.53% |

Data: CoinGecko and Solana mainnet vault snapshots. ANSEM inputs hash `ec9dc7f5ed67c8dd8f360dcb7de112b640b3d03a0724277e615257cac266ff8e`. BONK inputs hash `d280bf4c86474516d6bd14d1dc3cac1028fdd3b9f03ec90a086effdad4fd33b1`. The BONK reference case's concentrated-liquidity pool is outside the executable curve.

Search found two large ANSEM/USDC lookalikes with base mints `GvmPaRxZRRZobbjU41tas3uLXbnB2d98fWEZ54Wa3JJp` and `57mvFBEuVT7nukF9fEesWdu9QndP4QTJDsPBYzFxZVY4`. Neither pool address appeared in the real mint’s CLI report. A separate ANSEM/USDC pool does contain the real token. Run the two mint commands in README for fresh quotes.

## Stage 2 — complete

Both programs are executable on devnet. The keeper published a feed for test mint `4cxj3Yx1yRqqbwwYFm1U6PKyLhWUdKdCPfzMcjazyQ9M` and pool `FHhLCpwEp7vwhw4VREb375BsWKjHKLbRREP1gYMwJQkb`. The guard accepted the initial price, passed through CPI and rejected the price after a pool swap moved it outside the band. The runner also checked wrong accounts and distressed health. [Keeper transaction](https://explorer.solana.com/tx/5obVRhyZMP9eAdERDFp3CNBmnEwkNKXTBm23WcnmjhzAgyJ2UjVrhLPGgwVnRUrkuZf2zumFP3Gi9H3b1Rfv7AWr?cluster=devnet) · [Healthy price check](https://explorer.solana.com/tx/tPcGkTkdWgoYscFhkiu57GYe7SsgQ9htmPFXPAHeh9cD7AeRXKGPeQUaE91zwfEU5DLyA2ZHw6BwyhCwfgvQbsY?cluster=devnet)

- [Depth feed deployment](https://explorer.solana.com/tx/3Rn7o4Z5bFmsfvuDQQk62aE3kN1hNc7VdY9XxdGiXFoHXPHxZnGyAWkRymqfzjCiqqV72fkfypGsxWC7dHedw771?cluster=devnet) · [Demo pool deployment](https://explorer.solana.com/tx/2fW4hjbqWNhvXETQZJon9zvAA7VAa5nxkdU66rB2BPLZgrrwv2iALFQkJ4B3jJR8swxEMhZT1uwaRXSfYaPYqP5V?cluster=devnet)
- Windows strict TypeScript and all 10 Vitest checks passed. WSL Anchor tests passed locally, including stale-feed rejection. The deployed sBPFv3 binaries passed the same integration suite on a separate Agave 4.4.2 validator. The build tool emitted a syscall warning for the feed binary. Both devnet runs executed the feed successfully.
- Run `pnpm keeper --network mainnet-read <mint>` for read-only feed proposals. Run `node tests/feed-integration.cjs --devnet` with the funded project keeper and built IDLs for a fresh devnet check.
- The onchain guard supports the demo constant-product pool and the two concentrated-liquidity layouts. Third-party constant-product markets have off-chain support. Adding their vault accounts to the onchain guard remains future work.

## Stage 3 — complete

The five-bidder run settled on devnet at 1.1 test quote tokens per base token. The seller sold 10 base tokens. The integration runner checked individual fills of 4, 4, 2, 0 and 0, excess refunds, the unrevealed deposit penalty, and the seller's exact balance change. A second below-reserve auction cancelled. Local Anchor and devnet tests also verified wrong salt, insufficient deposit, a blocked clear outside the price band, pause and resume, and double settlement rejection. [Devnet lot](https://explorer.solana.com/address/2TMtJZSpH5aSBifZcPeuPLMYDDk9NXHZdcEWcSzoBg4X?cluster=devnet) · [Pause](https://explorer.solana.com/tx/1bshZGFrYh9j64qMaPaZRQW4S1X6dS86BhJpuDqAbzTU69du2ngg4eUWip5JyRh3Xxz7zNbYsWVgX4M1Hfb2X4M?cluster=devnet) · [Settle](https://explorer.solana.com/tx/YmNuxeArzWcNRCxzYXYMH2EMYzSV3PruUiyZLBzmKJ3HhUPmnhbWntc5q3jCdKpcWnTt9ovgEHy5FP7fmbhmqov?cluster=devnet)

Run `anchor test` in WSL or `node tests/feed-integration.cjs --devnet --auction` with the keeper. The program ID is `E9rRvnxncXEwwd1TZFfYyehHrzN4gAxGqkwpBDuheDnu`.

## Stage 4 — complete

The Next.js desk connects Wallet Standard wallets through the Solana wallet adapter. A headless Edge test used two disposable devnet wallets to create a lot, commit a bid, download the salt backup, reveal, clear, claim tokens and settle the seller. The browser verified the results hash against the settled account and opened the case table and caveats. Phantom, Solflare and Backpack extension prompts were not individually tested. [Browser-settled lot](https://explorer.solana.com/address/FncEQ5BY5Fxc9x9ACkCWfqo6rMrMTpLZ6hASJbzRs7aN?cluster=devnet)

Run `pnpm api` and `pnpm web` in separate terminals. The browser requests mainnet depth from the API and submits auctions to devnet. Missing Liquidity history or concentration is shown as missing. Browser clearing uses legacy transactions and has been tested with small bid sets.

## Stage 5 — complete

`pnpm demo` created and settled a fresh five-bidder devnet auction. The settlement carries an SPL Memo containing the SHA-256 of the exact JSON report bytes. The runner independently read back both the lot hash and the memo. For lot `HZCvQH9zrxFca5H2RmsfKdPpsJJ3BpiE6t9wsbWWQZxV` the digest was `f9df8ea1bfe87c2e23f9c40067b3fc8c4fb3fc4a92d83288746d20d652395aa1`. The CLI printed create, pause, resume, clear, settle and certificate links. [Settlement and memo](https://explorer.solana.com/tx/4ur91RWefzb1vJGMYYSrriQBH2M7dYC7gGc5ECCruv1XhEmfPwE8JTwedYtyc8yse6ePR4geFFS1AinAbPdCnkKj?cluster=devnet)

## Stage 6 — complete

A fresh Windows clone installed the frozen lockfile and ran the judge quickstart with the configured devnet signer outside the clone. It started without a copied `.env`, local build products or program keypairs. The five-bidder auction settled in lot `AbVhUN4Yt9aUqCrsqQ8wGXSTG58RAtsW14JNNWAFDbCc`. The certificate SHA-256 was `82c135e7c0ef475fea4cf847a14f2f26e23dc767634ac284b8e6e73cadbed85b`. The fresh web server accepted the downloaded report, rejected a one-byte modification and matched the report reconstructed from the lot. [Settlement and memo](https://explorer.solana.com/tx/34168ovibEnspVLT52Lq2rZpD49cyDVYJxQG7Zuu9vd46ZeHJ3k5DpLwLSrfY3qYBar6k6ThJTZ6xmbY4G76BSf6?cluster=devnet)

The real ANSEM web lookup initially hit the proxy's 30-second timeout. After the fix it displayed all four curve sizes from 2,734 discovered pools, the attribution and the inputs hash. Windows strict TypeScript checks, 10 Vitest tests and the optimized Next build passed. Gitleaks 8.30.1 scanned Git history with three exact historical public-mint fingerprints excluded.

### Known limits

- Only constant-product pools contribute executable proceeds. CLMM and Whirlpool spot reads work. Tick traversal, Meteora, bonding curves, Token-2022 transfer hooks/fees, and conversion routes beyond SOL, USDC and USDT remain future work.
- The onchain constant-product guard supports the demo pool. Third-party constant-product vault decoding runs offchain. Archived reserve history and backtested health rules remain future work. Health uses observed flows and reports missing coverage.
- Browser clearing uses legacy transactions. A large list of bid accounts can require an address lookup table. Five bidders were tested end to end. Wallet Standard browser tests used disposable signers. Individual wallet extension prompts remain untested.
- The live demo uses the configured, funded devnet keeper. Public viewers can verify existing certificates without the signer. Devnet test tokens have no CoinGecko reference price or holder-concentration history. The demo uses SPL Memo attestations.

### Judge commands

From a fresh clone on the project workstation, use the four PowerShell commands in [README](README.md#judge-quickstart). `pnpm demo` prints the create, pause, resume, clear, settle and certificate links. `pnpm web` serves the report verifier. Run `pnpm api` in a separate terminal to enable mainnet pricing with the ignored CoinGecko configuration.

## Mainnet depth cross-check

Data: CoinGecko. Jupiter supplies the independent exact-input USDC quote. USD comparisons use the observed USDC/USD conversion. Both runs started 2026-12-06T05:54:49.000Z.

| Token | Nominal sale | Partial pool proceeds | Jupiter USD | Difference | Above 5% |
| --- | ---: | ---: | ---: | ---: | --- |
| ANSEM | $100,000 | $75,170.05 | $80,919.45 | 7.11% | Yes |
| ANSEM | $1,000,000 | $236,608.8 | $236,459.05 | 0.06% | No |
| BONK | $100,000 | $12,538.79 | $70,305.3 | 82.17% | Yes |
| BONK | $1,000,000 | $14,140.56 | $91,012.25 | 84.46% | Yes |

ANSEM admitted 2 of 2734 pools. BONK admitted 4 of 3474 pools. The API and CLI list every excluded address, its reported reserve and the reason. The two largest otherwise eligible concentrated pools per mint receive up to 12 directional arrays each. Missing 24-hour removal evidence excludes a pool even when its ticks or bins can be decoded. A large disagreement means the admitted curve omits executable routes. It is unsafe to interpret the estimate as the best market-wide exit.

## Secret history audit

The all-ref Gitleaks scan found zero leaks. A separate scan of historical blobs found no copy of the configured CoinGecko key, valid Solana CLI keypair array, tracked .env or .local file. Git ignores both paths. Reproduce with `node scripts/audit-history.mjs` and `gitleaks detect --log-opts=--all --redact`. The three existing fingerprint exceptions are public mint identifiers from the case evidence.

## Judge mode

Use `pnpm demo --judge` after installing dependencies. A disposable signer creates both mints and a scoped demo feed with a pinned reference. The public faucet declined the first automated request. The retry path retained the destination wallet, and it received devnet SOL separately for integration testing. The final clone run below records settlement verification.

## Legacy bid limit

The onchain commitment instruction admits up to 22 bidders. The browser shows the cap. The four-pool transaction measures 1,207 bytes at 22 bids and 1,240 at 23. Existing lots retain their settlement path.

## Hosted demo

**https://uiriamuzu.github.io/fair-exit-desk-demo/** serves a static devnet build of the desk with no API key. It links the settled lot `AbVhUN4Yt9aUqCrsqQ8wGXSTG58RAtsW14JNNWAFDbCc`, whose certificate verifies in the browser, and the live lot `8Kvv2PFXdpmtjyV1itgNqPn2R5inRT1toWEmpFAE2S13`, which accepts commitments until 16 December 2026 21:44 UTC. The demo pool upgrade added a once-per-wallet faucet claim of 100 test USDC. `node tests/feed-integration.cjs --devnet --live` opened the lot and verified a claim from an independent wallet ([claim](https://explorer.solana.com/tx/3do57kfCjUCskYUGUk5873iwKS9aH1uhsqaLjEkUddYHXoSoVBnLw4AxKPCBtWsRqz6DsgT7D3cpNVVhiAJHPmgy?cluster=devnet)). The same Playwright smoke test (`pnpm test:desk`) passed locally and against the hosted URL. It covered the recorded ANSEM report on a 390-pixel viewport, the explicit live-pricing error state, certificate verification, the live lot status and risk card, and the case evidence links. Live pricing of arbitrary mints needs the API host described in [DEPLOY.md](DEPLOY.md). The Vercel route requires the owner's login.

## Product polish

The seller's **How we priced this** panel labels partial depth and plots admitted-pool proceeds against Jupiter across the four size buckets. It keeps the table view and lists admitted pools. Rejected pools are grouped by reason with counts, and excluded liquidity is ordered by reported reserve. The panel ends with the inputs hash. The bidder risk card lists feed health, guard band, feed age with an explicit stale warning, pools observed, depth at three slippage levels, mint and freeze authority, and the lot's pool dump value. Every data panel carries the CoinGecko attribution. The pricing panel has distinct empty, loading and error states. The browser test checks phone-width layout at 390 pixels on the desk and lot pages, along with chart keyboard focus, the partial-depth label and the risk-card fields.

## Tests

`pnpm test` runs 22 Vitest checks in 9 files, and all pass. New concentrated-liquidity tests check Orca and Raydium tick square roots against each other. They compare a Whirlpool full-range and partial sell with the closed-form CLMM invariant, and check a Raydium buy-side ladder that crosses an initialized tick with an input fee. A Meteora bin is checked through the SDK's own bin quote with a 0.25% base fee. Judge mode has three tests covering the faucet retry, credited balance and resumable wallet. The transaction-size test checks the bid cap. `node tests/feed-integration.cjs --devnet --bid-cap` exercised the cap onchain: lot `Bb5pFjyWi6gZv3Kt6zbKzNC8w18BMhcwfuKJKAHCyp64` accepted 22 commitments and rejected the 23rd with `BidLimit`. Browser checks are `pnpm test:desk` (static or hosted desk) and `node tests/browser-devnet.cjs` (full seller and bidder lifecycle with disposable wallets against a running `pnpm web`).
