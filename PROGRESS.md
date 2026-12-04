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

## Stage 2 — in progress

Anchor 0.31.1 and Agave 2.2.14 are installed in WSL Ubuntu. The project devnet payer is `AZic3wAPx1QA6sQBE6xUJiGk8CXhbQKkqCrkSh8obcrt`. The RPC faucet returned 410 and directed funding to the interactive Solana faucet. Stages 3–6 are pending.
