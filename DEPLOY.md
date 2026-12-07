# Deploying the desk

## Hosted demo (live)

**https://uiriamuzu.github.io/fair-exit-desk/** is a static build of `apps/web` served by GitHub Pages from this repository. It talks to Solana devnet from the browser and contains no CoinGecko key. It offers:

- **Browse a settled auction**: the certificate for lot `AbVhUN4Yt9aUqCrsqQ8wGXSTG58RAtsW14JNNWAFDbCc`, with in-browser hash verification against the onchain report hash.
- **Join the live demo auction**: a lot whose commit window stays open until the time printed on the page. A connected devnet wallet claims 100 test USDC once from the faucet PDA, then commits a sealed bid on the lot page.
- **A fresh mainnet snapshot**: depth reports for a watchlist of long-tail tokens plus today's trending ones, refreshed every six hours, each with the best route, the vetted-pool model, pool admissions and exclusions, and the inputs hash. Live pricing of an arbitrary mint needs the API (below). The page says so instead of failing silently.
- The case studies and their evidence files.

`pnpm test:desk https://uiriamuzu.github.io/fair-exit-desk` runs the browser checks against the hosted copy.

### How it is published

[.github/workflows/desk.yml](.github/workflows/desk.yml) runs `pnpm check` and `pnpm test` on every push. On `main`, every six hours and on manual dispatch it then:

1. runs `pnpm reports` with the `CG_API_KEY` repository secret (and `SOLANA_RPC_URL` if set) to price the token list. If this step fails, the committed snapshot is published instead;
2. builds the static desk with `pnpm desk:export /<repository name>`;
3. fails if the key string appears anywhere in `apps/web/out`;
4. deploys `apps/web/out` to GitHub Pages (Settings → Pages → Source: GitHub Actions).

To publish from a fork, add your own key: `gh secret set CG_API_KEY`. To build by hand, run `pnpm reports`, `pnpm desk:export` and `pnpm test:desk`. For another host, pass a different base path: `node scripts/export-web.mjs /your-path`, or `node scripts/export-web.mjs ""` for a domain root.

### Refresh the live lot

The lot's addresses are in `apps/web/live.json`. When its commit window has closed, the operator (the funded devnet keeper in `.local/devnet-deployer.json`, or `FAIR_EXIT_KEEPER_KEYPAIR`) opens a new one:

```
node tests/feed-integration.cjs --devnet --live
```

This command creates a fresh base mint, pool, feed and test-USDC mint. It assigns the mint authority to the faucet PDA, opens a 10-day lot and checks a faucet claim with an independent wallet. It then rewrites `apps/web/live.json`. Commit the manifest, re-export and republish. Bidders reveal on the lot page during the reveal window; the clear step is then available there to any wallet. The guard rejects a stale feed, so the operator refreshes it first with `pnpm keeper --network devnet --pool <pool from live.json>`.

The faucet program only mints from a mint whose authority was explicitly assigned to the `["faucet", mint]` PDA. It mints a fixed 100 test USDC per wallet, enforced by a `["claim", mint, wallet]` receipt account.

## Full server deployment (optional, needs your Vercel login)

The static host cannot run live mainnet pricing because that requires the CoinGecko key on a server. The Vercel CLI on this workstation is not signed in, so these steps need your account:

1. `pnpm dlx vercel login`, then `pnpm dlx vercel link` from the repository root. Choose a Hobby scope, create a project named `fair-exit-desk` and set the root directory to `apps/web`.
2. In **Settings → Build and Deployment**: framework Next.js, Node 22, **Include source files outside of the Root Directory** on, install command `pnpm install --frozen-lockfile`, build command `pnpm run build`.
3. Live pricing runs in the standalone API (`pnpm api`), not inside Next.js. Run it on any host with the `.env` at repository root (`CG_API_KEY`, optional `SOLANA_RPC_URL`) behind HTTPS. Then set only that origin as `DEPTH_API_URL` in the Vercel project. The key never reaches the browser, because the browser calls `/pricing/*` and Next.js rewrites to the API.
4. `pnpm dlx vercel deploy --prod`. Open the URL signed out and check **Browse a settled auction**, **Join the live demo auction**, **Cases** and a live price lookup. 

[Vercel monorepo setup](https://vercel.com/docs/monorepos) · [Production deployment](https://vercel.com/docs/cli/deploy)
