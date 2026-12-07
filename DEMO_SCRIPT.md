# Demo video script (3 minutes)

## Before you record

1. Open a terminal in the repository folder and run `pnpm install --frozen-lockfile` once.
2. Run the judge auction **before recording**, because it takes 2–4 minutes on public devnet:
   ```sh
   pnpm demo --judge
   ```
   Keep the terminal. You need these lines from its output: `Keeper update … pool <POOL> mint <MINT>`, the `create`, `pause`, `resume`, `clear` and `settle` explorer links, and `Verify in the desk http://localhost:3000/certificate/<LOT>`. If the public RPC prints many `429` retry lines, you can set `DEVNET_RPC_URL` to a devnet RPC of your own for cleaner output. Then fund the judge wallet at https://faucet.solana.com, because a private RPC may not serve airdrops.
3. In a second terminal run `pnpm web` (needed for the devnet seller flow and the certificate). The hosted desk already shows a fresh mainnet snapshot, so `pnpm api` is optional.
4. Open these browser tabs in order:
   1. https://uiriamuzu.github.io/fair-exit-desk/cases/
   2. https://uiriamuzu.github.io/fair-exit-desk/ (the hosted desk opens the latest ANSEM report)
   3. the `pause` explorer link from step 2
   4. `http://localhost:3000/certificate/<LOT>`
   5. https://uiriamuzu.github.io/fair-exit-desk/live/
   6. http://localhost:3000/ (for the devnet seller flow)
5. Use a 1280-pixel-wide browser window and zoom to 110%.
6. Before recording, read the ANSEM $1M row on the hosted desk and say those numbers. The figures below are from the 6 December 2026 23:46 UTC snapshot and change every six hours.

## Script

### 0:00–0:25 · The problem (tab 1: Cases)

Point at the **ANSEM** row.

> "In November, ANSEM fell 32% in two hours. The biggest seller dumped 6.1 million tokens straight into the pool and got $121,000. Quoted prices are not what a large holder receives. Fair-Exit Desk prices the exit honestly and gives sellers an auction instead of a dump."

Scroll briefly to **Caveats**.

> "The caveats say what this data can't prove."

### 0:25–1:00 · Price the block (tab 2: hosted desk)

The ANSEM report is open. Point at **If you sold it all now**, then the table.

> "Dump $1 million of ANSEM right now and the best executable route, Jupiter across every venue, returns about $246,000. Seventy-five cents of every dollar is gone. Our own model, reading only pools that pass our risk checks straight from onchain ticks and vaults, explains all of that route."

Point at **Sell plan**.

> "Your options: dump $100k now and get about $82,000. Sell it in 24 hourly pieces and get about $98,000, but you carry 5% price risk for a day and lean on the pools refilling. Or auction the whole block to bidders who must beat the dump price."

Hover the **$1M** point on the chart. Scroll up to **Latest snapshot**.

> "This refreshes every six hours for fifteen long-tail tokens. GIGA loses 68% at a million, BONK 88%. Tiny trending tokens show when no route can fill the size at all."

Click back into the ANSEM report and scroll to **Rejected pools**.

> "Every rejected pool has a reason. Copycat ANSEM/USDC pools claiming $260 and $316 million in reserves are filtered because they don't contain the real mint."

Point at **Inputs SHA-256** and the **Data provided by CoinGecko** link.

### 1:00–1:35 · Seller flow (tab 6, then the terminal)

In **Create a lot**, paste `<MINT>` from the judge run into the mint field, type `10` and click **Check pool proceeds**.

> "On devnet the same desk reads our test pool. It shows what 10 tokens would fetch by dumping, sets that as the reserve, and records the feed's inputs hash."

Switch to the terminal output.

> "The judge run created this lot with a throwaway wallet. Five bidders committed salted hashes with escrowed test USDC, then revealed."

Click the `create` link and show the transaction in the explorer.

### 1:35–2:05 · Guard pause (tab 3: pause transaction)

Scroll to **Program logs**. Point at `Instruction: Guard`, the nested `Instruction: PriceStatus` call into the Depth feed program `5o62…`, and its return value `AA==`, which means false: the pool is out of band.

> "Mid-auction we pushed the pool price outside its posted band. Anyone can call the guard. The auction asks the Depth feed through CPI, the feed reads the live pool and says no, and the lot pauses. Nobody can clear into a manipulated price."

Go back to the terminal and click the `resume` link.

> "Once the pool is restored, the lot resumes with its remaining time preserved."

### 2:05–2:35 · Settlement and certificate (tab 4)

> "Clearing is uniform-price. Every winner pays the lowest filled price, with partial fills."

Point at **Clearing price** and **Saved vs pool**. Click **Verify report** and wait for **Verified against the settled lot**. Click **Download report JSON**.

> "The seller's settlement stores the SHA-256 of this report on the lot and in an SPL Memo. Anyone can download it and check it, without trusting us."

Click **Onchain lot & report hash ↗** and show the hash on the explorer.

### 2:35–3:00 · Depth feed as reusable infra, and live auction (tab 5)

> "The Depth feed is a standalone program. Any Solana protocol, whether a lending market, launchpad or treasury tool, can CPI into `check_price` and refuse to act on a pool outside its risk band."

On the live page, connect a devnet wallet and click **Claim 100 test USDC**, then **Open live lot**.

> "Judges can join this live auction right now with free test USDC. Fair-Exit Desk: honest depth, a sealed-bid exit, and a certificate anyone can verify."

## Shot list fallback

If devnet is slow while recording, use these settled examples:

- Settled certificate: https://uiriamuzu.github.io/fair-exit-desk/view-certificate/?lot=AbVhUN4Yt9aUqCrsqQ8wGXSTG58RAtsW14JNNWAFDbCc
- Pause transaction from an earlier run: https://explorer.solana.com/tx/1bshZGFrYh9j64qMaPaZRQW4S1X6dS86BhJpuDqAbzTU69du2ngg4eUWip5JyRh3Xxz7zNbYsWVgX4M1Hfb2X4M?cluster=devnet
- Settlement with memo: https://explorer.solana.com/tx/4ur91RWefzb1vJGMYYSrriQBH2M7dYC7gGc5ECCruv1XhEmfPwE8JTwedYtyc8yse6ePR4geFFS1AinAbPdCnkKj?cluster=devnet
