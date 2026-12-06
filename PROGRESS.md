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

## Stages 3–6 — pending

The auction, web app, certificate, demo and fresh-clone test follow Stage 2.
