# Decisions

- Use the build spec supplied in chat because the repository had no root BUILD_SPEC.md at the start.
- Use the Solana mint on either side of each trading pair as its identity. Pool names and ticker searches are for discovery only.
- Count complete one-minute closes over 30 minutes for the reference. Accept a last candle up to five minutes old to accommodate the API's publication delay.
- Route to SOL, USDC and USDT. Other quote assets need a second executable leg before their proceeds can support a USD reserve.
- Exclude CLMM reserves from constant-product execution because swaps can cross initialized ticks.
- Mark unavailable liquidity history explicitly. For a constant-product LP mint, an indexed last transaction older than 24 hours establishes that no LP tokens were minted or burned in the window.
- Estimate reserve trend from observed net liquidity flows until archived reserve snapshots are available. Publish health coverage and return missing health when inputs are insufficient.
- Read each pool state, vaults, mint accounts and fee config together at one confirmed slot. Preserve per-pool slots and exact integer reserve strings in the audit input.
- Create a small SPL-backed constant-product program for the demo. Its real swaps update reserve state atomically and can move the guard beyond the posted band on either localnet or devnet.
- Use Q64 quote atoms per base atom and group proposals by quote mint so liquidity weights have the same denomination.
- Initialize guard configuration through the program upgrade authority to prevent a third party claiming the administrator role on deployment.
- Keep third-party constant-product decoders off-chain while the CPI accepts only pool accounts. Raydium and PumpSwap vault balances are held in separate accounts.
- Build separate sBPFv3 ELFs for devnet because SIMD-0500 rejects new sBPFv0–v2 deployments. Retain the Anchor 0.31 local test build and its IDLs.
- Expose a CPI that returns the price verdict so a caller can persist a pause. The strict price check still fails the transaction when the guard trips.
- Break ties at the clearing price by commitment order and round each filled bid's cost up to the nearest quote atom. The quote mint uses six decimals.
- Preserve the remaining time in each open bidding window during a pause, with a ten-second minimum extension. A repeated failed check during the same pause cannot repeatedly extend deadlines.
- Show mainnet USD pricing and devnet test-token lot terms with distinct mints and units. The demo token has no CoinGecko USD reference.
- Discover installed wallets through Wallet Standard and test the browser flow with disposable signers so the project keeper stays server-side.
- Use an SPL Memo in the seller's settlement transaction alongside the lot's report hash. Judges can verify the UTF-8 JSON bytes with the browser and an ordinary explorer.
- Allow ten minutes for a cold pricing request through the Next.js proxy. Its 30-second default cut off the real ANSEM lookup while the API was still paging.
- Scope the secret-scan exceptions to the three original case-file fingerprints. Each matched value is a public token mint.

Use the largest two concentrated venues by reported reserves after basic admission filters, bound RPC reads to 12 directional arrays and exclude missing risk evidence. Compare identical token atoms against Jupiter and flag absolute disagreement above 5% of Jupiter USD proceeds.

Scan Git history across every local ref with Gitleaks plus an exact comparison against the local API key and cryptographic validation of 64-byte Solana keypair arrays. Report only object IDs and paths for findings.

Allow a freshly created demo base mint to sign for a feed pinned to its own canonical demo pool. Refreshes keep the initial onchain reference and reject out-of-band observations. A separate rule version distinguishes demo and keeper-managed feeds.

Cap new commitments at 22. Serialize the actual clear instruction with four distinct pools, one signer and the browser compute budget to verify the 1,232-byte legacy transaction limit.

Host the public demo as a static export on GitHub Pages because the workstation's Vercel CLI is not signed in and GitHub is. The static copy carries no API key: it shows the recorded ANSEM and BONK reports and states that live pricing needs the server API. Only the built `apps/web/out` is published, in a separate `fair-exit-desk-demo` repository; the source repository stays private until the owner chooses to publish it.

Fund judge wallets in the hosted demo through a `claim_test_quote` instruction on the demo pool program. A mint opts in by assigning its mint authority to the `["faucet", mint]` PDA; each wallet can claim 100 test USDC once, enforced by a `["claim", mint, wallet]` receipt. The judge pays its own devnet fee and rent, so no operator signer is exposed.

Give the demo runner its own RPC fetch that retries 429 and 5xx responses with jittered backoff for about two minutes, and disable web3.js's five short retries. A fresh-clone judge run on public devnet exhausted the built-in retries mid-auction.

Stand in for the judge's manual faucet visit during the final clone check by sending 0.3 devnet SOL from the project keeper to the printed disposable address. The fallback message itself was verified first.

Anchor every headline to the best executable route: for each size, the larger of the vetted-pool model and Jupiter's exact-input quote for the same token atoms. Report the vetted share (model ÷ best route, capped at 100%) beside it, and set the suggested auction reserve to at least the best route. Judging asks "are the numbers right?"; a headline below what Jupiter already pays would understate the exit and make the auction reserve too low.

Scan at most five pages (100 pools) per mint, sorted by CoinGecko's `h24_volume_usd_liquidity_desc`, and say in the report when the scan was capped. BONK has about 3,500 pools; reading all of them took several minutes per lookup while the pools past the first pages held dust.

Use a forward-filled 30-minute TWAP that needs at least five traded minutes, then fall back to the busiest pool's current CoinGecko price, labelled in the report. The strict 30-of-30-candle rule left most long-tail tokens with no reference price at all.

Take decimals from CoinGecko token info when no admitted pool supplies them, take USDC/USD from CoinGecko's onchain simple price when the token has no USDC pool, and report Jupiter's `NO_ROUTES_FOUND` as "No route can fill this size". Small trending tokens otherwise showed blank rows.

Host the desk from the public source repository `uiriamuzu/fair-exit-desk` and refresh it with a scheduled GitHub Actions job (every six hours) that prices a watchlist plus up to five trending Solana tokens. The key is the `CG_API_KEY` repository secret, used only inside the job; the job fails if the key string appears in the build output. The owner chose this over a hosted API server. The previous `fair-exit-desk-demo` repository is superseded.

The workstation's main GitHub token lacks the `workflow` scope. The owner chose to add their second account, `willy264`, which has it, as a push collaborator on both repositories rather than re-authorise. Pages is set to build from the workflow, and the hand-published `gh-pages` branch is no longer served.

Add a sell plan beside the auction: dump now versus 4, 12 or 24 equal sales over 24 hours. Price each chunk with a real Jupiter quote and the vetted-pool model at that chunk size rather than scaling the curve, so no number is interpolated. State the two assumptions that flatter chunked selling instead of hiding them: pools refill between sales (shown as each chunk's share of an hour's onchain DEX volume), and the unsold tokens carry price risk, estimated as hourly volatility from 48 CoinGecko hourly candles times √(T/3), the standard deviation of the average price for an even sale over T hours.

Enter the Seeker track with a separate app, Fair-Exit Pocket (`uiriamuzu/fair-exit-pocket`), built from the official Solana Mobile `expo-web3js-paper` template. It reads the desk's published reports and `live.json` instead of calling CoinGecko, so no key ships in the APK. It builds auction instructions from the IDL byte layouts rather than bundling Anchor in React Native. A local release build used about 9 GB and filled the workstation's drive before finishing, so the APK is built by GitHub Actions and attached to a release.

Record both demo videos automatically rather than leaving them to the owner: Playwright drives the hosted desk, the Android emulator's own recorder captures the app, a synthetic voice (Microsoft Edge neural TTS) reads the narration, and captions are burned in. Every number spoken was read from the live snapshot or report at recording time. Waits for wallets, quotes and confirmations are cut out of the app video, and each cut is listed next to its clip. The owner can re-voice from the transcripts.

Fix the React Native 0.88 Android crash "Unable to find parentView for tag" (react-native#60018) with React Native's own workaround flag, `disableViewPreallocationAndroid`, set by a config plugin after the default flags load. The upstream fix is not in any 0.88 release, and downgrading React Native would mean leaving the official template's versions.
