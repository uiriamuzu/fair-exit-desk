# Build progress

## Status (7 December 2026)

Since the 6 December final status, the desk was strengthened for judging:

- **Best-route headline.** Every size now shows the better of the vetted-pool model and Jupiter for the same token amount, with the vetted share beside it. BONK's $1M row went from a misleading $14k (vetted pools only) to $121k best route with a 12% vetted share.
- **Fast lookups.** Pool scan capped at the 100 most active pools; a cold lookup takes about 30 seconds instead of several minutes.
- **Reference price for quiet tokens.** Forward-filled TWAP with a labelled pool-price fallback. All 15 tokens in the latest snapshot have numbers, or an explicit "No route can fill it".
- **Fresh hosted numbers.** `pnpm reports` prices BONK, WIF, FARTCOIN, BOME, MOODENG, POPCAT, MEW, PNUT, GIGA, ANSEM and up to five trending tokens. The hosted desk lists them, opens ANSEM by default, and opens any token's full report.
- **Public source and hosting.** Source: https://github.com/uiriamuzu/fair-exit-desk. Hosted desk: https://uiriamuzu.github.io/fair-exit-desk/. `CG_API_KEY` is a repository secret. The `Desk` workflow verifies every push and republishes fresh reports to Pages every six hours; its first scheduled run priced 15 tokens and passed the key-leak check.
- **Submission docs.** README sections are now titled "How Coingecko API is used" and "How Solana is used", the quickstart has the real clone URL, and README, SUBMISSION and DEMO_SCRIPT use the 6 December 23:46 UTC snapshot.
- **Sell plan.** Every report compares dumping now, 4/12/24 sales over 24 hours (each quoted at its own size) and the auction, with price risk from hourly candles and each sale's share of hourly DEX volume.
- **Tests.** `pnpm check`, 32 Vitest checks and `pnpm test:desk` pass (locally and against the hosted desk).

- **Seeker app.** [Fair-Exit Pocket](https://github.com/uiriamuzu/fair-exit-pocket) is built from the official `expo-web3js-paper` template. Its claim and commit instructions were sent on devnet from Node and the stored commitment matched. The desk now publishes `live.json` and opens `/?mint=` links for it. Building the APK locally filled drive C:, so the APK is built by GitHub Actions on every push and attached to a release: https://github.com/uiriamuzu/fair-exit-pocket/releases/latest. The release APK was then run on an Android emulator with the Mobile Wallet Adapter test wallet: sign-in, the exit check of a mainnet wallet, the exit report, and a devnet test USDC claim and sealed-bid commit signed through MWA all worked. That run found and fixed three bugs (a crash after sign-in, a crash on the Auction tab after a restart, and wallet sends failing with "Blockhash not found"), and added a workaround for a React Native 0.88 Android crash (react-native#60018).

### Still to do by hand (owner)

1. Watch the two demo videos, saved outside the repo in `Videos/fair-exit/` (desk: 2:38, Pocket: 1:58), then upload them (for example to YouTube, unlisted). The narration is a synthetic voice with burned-in captions; the transcripts are next to the videos if you would rather re-voice them.
2. Submit both entries: the desk with [SUBMISSION.md](SUBMISSION.md), and Pocket with its own SUBMISSION.md, adding the video links.
3. Reveal and clear the live lot after 16 Dec 2026 21:44 UTC, or open a new one. It has 4 of 22 bidders: the Node check plus three emulator wallets from the app test. The emulator bids' reveal salts live only on that emulator, so reveal them from there, or let them stay unrevealed.

## Earlier final status (6 December 2026)

### What works

- **Depth engine and API.** The engine discovers pools by mint, gives an admission verdict with a reason for every pool, and reads constant-product vaults and concentrated ticks and bins (Orca Whirlpool, Raydium CLMM, Meteora DLMM, top two per token) at one slot. It splits the sale optimally across admitted venues and cross-checks each size bucket against Jupiter, flagging gaps above 5%. Output carries a "partial depth" label, the excluded liquidity, a suggested reserve and an inputs hash. The recorded ANSEM and BONK numbers are in the README.
- **Devnet programs.** Depth feed `5o62YZXBhizBKaHFKzBtbFdVhZRrqpT2wLUWbwfrE4Kf`, Fair-Exit auction `E9rRvnxncXEwwd1TZFfYyehHrzN4gAxGqkwpBDuheDnu`, demo pool and faucet `5jEiy6jiQ46J58xA1JM3sE5JrAEKfgpugjMJNTEoHSK6`. Sealed commit and reveal, CPI price guard with pause and resume, uniform-price partial fills, a 22-bid cap enforced onchain, and settlement with the report hash and an SPL Memo.
- **Judge mode.** `pnpm demo --judge` ran end to end from a fresh clone in a new folder, following only the README. Lot `E8eocfSgZLXGPSCbMX5d8WoEpeWK1Z9s6F1gDipNyARs` settled at a 1.1 clearing price, 10.11% above the pool dump value ([settle](https://explorer.solana.com/tx/4eFhrEqScnrzFtdP6xqSq9MhQuwVfEN1rxwCuHrCiN2wLEN7H9qwE6p1XNz9Uu2hEJAHE1oBAYLEWQX8yrjDQUia?cluster=devnet)). The clone's desk verified the reconstructed and downloaded reports and rejected a one-byte change. The public faucet refused the automated airdrop, and the run printed the documented faucet.solana.com fallback. The project keeper sent 0.3 devnet SOL to stand in for that manual step. A first rerun then hit public-RPC rate limits, which led to the patient-retry fix.
- **Hosted demo.** https://uiriamuzu.github.io/fair-exit-desk-demo/ (static, devnet, no key). It has a settled certificate, the live lot `8Kvv2PFXdpmtjyV1itgNqPn2R5inRT1toWEmpFAE2S13` (commits until 16 Dec 2026 21:44 UTC) with a once-per-wallet 100 test-USDC faucet, the recorded ANSEM and BONK reports and the cases page. `pnpm test:desk <url>` passes against it.
- **Product.** The "How we priced this" panel shows a depth-vs-Jupiter chart, the table, admitted and rejected pools with reasons, excluded liquidity and the inputs hash. The bidder risk card is complete, the cases page includes caveats, every data panel carries CoinGecko attribution, there are empty, loading and error states, and the layout is checked at phone width.
- **Tests.** Both repository and fresh clone pass `pnpm check` and 22 Vitest checks. Onchain bid-cap, browser and devnet integration runs are recorded below.
- **Secrets.** The `.local/`, `.env` and `apps/web/out/` paths are git-ignored. Gitleaks over all refs found no leaks, and `node scripts/audit-history.mjs` checked 186 historical blobs with 0 findings. No keypair or API key was ever committed. The hosted build contains no key.

### Known limits

- Depth is partial. In the 6 December snapshots no concentrated pool passed admission because liquidity-event evidence was missing. BONK's admitted pools return far less than Jupiter (84% gap at $1M), and the desk flags this. Bonding curves, unsupported DEXs and two-leg routes are excluded.
- The hosted copy cannot price arbitrary mints live, because that needs the API with the CoinGecko key on a server. It shows recorded reports and says so.
- Public devnet rate limits and faucet refusals can slow judge mode. The runner retries patiently, and a refused airdrop needs one manual faucet visit.
- The bid cap is 22 per lot (legacy transaction without lookup tables).
- Wallet extension prompts (Phantom, Solflare, Backpack) were not individually tested. Browser flows used disposable Wallet Standard signers.
- The onchain guard decodes the demo pool, Raydium CLMM and Whirlpool. Third-party constant-product vaults are read offchain only.

### Judge commands

```sh
pnpm install --frozen-lockfile
pnpm demo --judge        # full devnet lifecycle with a throwaway wallet
pnpm web                 # open the printed /certificate/<lot> URL
pnpm check && pnpm test  # types + 22 offline tests
pnpm desk:export && pnpm test:desk https://uiriamuzu.github.io/fair-exit-desk
```

With a funded keeper (`.local/devnet-deployer.json` or `FAIR_EXIT_KEEPER_KEYPAIR`), run `node tests/feed-integration.cjs --devnet --bid-cap` for the onchain cap test, or `--live` to open a new public lot.

### You must do by hand

1. **Publish the source repository.** The code has no Git remote yet; only the static build is public (`uiriamuzu/fair-exit-desk-demo`). Create a GitHub repo, push `main`, and replace `<repository-url>` in the README quickstart with its URL.
2. **Record the video** with [DEMO_SCRIPT.md](DEMO_SCRIPT.md), then fill in the Superteam form from [SUBMISSION.md](SUBMISSION.md).
3. **Optional: a Vercel deployment with live pricing.** This needs your Vercel login and a host for `pnpm api` with your key. Steps are in [DEPLOY.md](DEPLOY.md).
4. **Before 16 Dec 2026 21:44 UTC, or after it:** reveal and clear the live lot. Refresh its feed first with `pnpm keeper --network devnet --pool 8iSpt1QbCPjc4q9sKNgv688W6zaVqnCwPqVAzuq64k5e`. Alternatively, open a new lot with `--live`, re-export and republish (see DEPLOY.md).
5. **Optional:** click through the live demo once with your own Phantom or Solflare devnet wallet.

# Build log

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
