# Fair-Exit Desk

A large holder can use Fair-Exit Desk to compare a direct pool sale with a sealed-bid, uniform-price auction. The Depth engine estimates how many dollars a block would fetch across the admitted Solana pools. This estimate provides the auction reserve benchmark. The case studies document how large the difference between a quoted price and sale proceeds can be.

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

```text
CLI → local Fastify API → Depth engine → CoinGecko Pro via cg-client
                                      → mainnet RPC via pool-reader
                       ← pool decisions, snapshot hash, curve and reserve
```

Pool discovery follows mint relationships. Admission examines pool age, GeckoTerminal score, reserve versus volume, anomalous trades in the last hour and liquidity removals in the last day. Live or unknown authorities appear as flags. Pools must pay out SOL, USDC or USDT for a supported USD conversion. CLMM accounts supply spot observations. Executable curves use constant-product pools, vault balances, fee accounts and a per-pool RPC slot. The optimizer equates marginal proceeds across the venues it uses. Outputs are indicative USD conversions of the quote assets before network costs.

The reference is the mean close across 30 consecutive completed one-minute candles in USD from the highest-volume admitted pool with complete recent data. Health compares recent hourly volume to the preceding 23-hour average and assesses withdrawal velocity and the reserve trend implied by net LP flows. Unavailable inputs produce missing values or explicit pool rejections.

| CoinGecko Pro operation | Purpose |
| --- | --- |
| Search pools | Discover case candidates by name |
| Token pools | Enumerate real mint pairs and read turnover, age and quote conversion |
| Pool by address | Inspect pool metadata and pair identities |
| Pool OHLCV | Calculate TWAP and case-window drawdown |
| Pool trades/range | Measure anomalous share and aggregate historical sells |
| Token info | Read gt_score, holder distribution and the mint/freeze authority flags |
| Pool liquidity_events | Inspect 24-hour LP adds and removals |

Data: CoinGecko. Only derived risk values and hashes are intended for onchain storage.

## Cases

See the saved [case table and caveats](cases/SUMMARY.md).

## Future work

Add CLMM tick traversal, Meteora and bonding-curve execution, routes from other settlement mints, transfer-hook/fee mints and capped virtual liquidity. Backtest health thresholds and compare the LP-flow reserve trend with archived reserve snapshots. The stage-by-stage implementation and deployment status is in [PROGRESS.md](PROGRESS.md).
