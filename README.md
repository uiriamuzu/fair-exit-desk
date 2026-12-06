# Fair-Exit Desk

A large holder can use Fair-Exit Desk to compare a direct pool sale with a sealed-bid, uniform-price auction. The Depth engine estimates how many dollars a block would fetch across the admitted Solana pools. This estimate provides the auction reserve benchmark. The case studies document how large the difference between a quoted price and sale proceeds can be.

## Judge quickstart

Use Node 20.19+ and pnpm 10.32.1 from a fresh clone. This deployment's feed accepts writes from project keeper `AZic3wAPx1QA6sQBE6xUJiGk8CXhbQKkqCrkSh8obcrt`. On the project workstation use the funded devnet signer at the path below. On another machine the operator supplies the path to its configured signer. The demo reads the external signer directly and uses the checked-in program IDLs.

```powershell
pnpm install --frozen-lockfile
$env:FAIR_EXIT_KEEPER_KEYPAIR = 'C:\Users\HP\Documents\people\hackathons\fair-exit-desk\.local\devnet-deployer.json'
pnpm demo
pnpm web
```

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

## Depth feed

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

`fair_exit` escrows base tokens in a lot PDA and quote deposits in a separate SPL vault. Each of up to 32 bidders commits a SHA-256 digest of the little-endian u64 price, little-endian u64 quantity in token atoms, 32-byte salt, and bidder public key. Identical prices fill in commitment order. Every winning bid pays the lowest filled price. The seller can collect proceeds independently of when bidders claim.

The guard checks the live pool at creation and clearing. A failed risk check during the auction pauses the lot. The five-bid integration run exercises partial allocation, pause and resume, wrong salt, insufficient deposit, below-reserve cancellation, forfeiture, and protection against double settlement. Run `anchor test` locally or `node tests/feed-integration.cjs --devnet --auction` against the deployed programs with the project keeper.

## Future work

Add CLMM tick traversal, Meteora and bonding-curve execution, routes from other settlement mints, transfer-hook/fee mints and capped virtual liquidity. Backtest health thresholds and compare the LP-flow reserve trend with archived reserve snapshots. The stage-by-stage implementation and deployment status is in [PROGRESS.md](PROGRESS.md).

The current onchain constant-product reader supports the demo pool. Supporting third-party constant-product markets onchain will require passing their SPL vault and fee accounts to the guard. The off-chain engine already reads those accounts. The devnet pool uses a separate demo health policy based on funded reserves and the absence of an LP withdrawal instruction.

The web client uses a legacy transaction to clear bids. Very large sets need address lookup tables to fit the transaction packet. Devnet test mints lack CoinGecko market history. Run `pnpm api` and `pnpm web` in separate terminals to use the desk at http://localhost:3000. The case table, lot results and certificate can be viewed without connecting a wallet.
