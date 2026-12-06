# Demo video script (3 minutes)

## Before you record

1. Open a terminal in the repository folder and run `pnpm install --frozen-lockfile` once.
2. Run the judge auction **before recording**, because it takes 2–4 minutes on public devnet:
   ```sh
   pnpm demo --judge
   ```
   Keep the terminal. You need these lines from its output: `Keeper update … pool <POOL> mint <MINT>`, the `create`, `pause`, `resume`, `clear` and `settle` explorer links, and `Verify in the desk http://localhost:3000/certificate/<LOT>`. If the public RPC prints many `429` retry lines, you can set `DEVNET_RPC_URL` to a devnet RPC of your own for cleaner output. Then fund the judge wallet at https://faucet.solana.com, because a private RPC may not serve airdrops.
3. In a second terminal run `pnpm web`. For live mainnet pricing also run `pnpm api` with your `.env`. Otherwise use the recorded ANSEM report, which is identical data.
4. Open these browser tabs in order:
   1. https://uiriamuzu.github.io/fair-exit-desk-demo/cases/
   2. http://localhost:3000/
   3. the `pause` explorer link from step 2
   4. `http://localhost:3000/certificate/<LOT>`
   5. https://uiriamuzu.github.io/fair-exit-desk-demo/live/
5. Use a 1280-pixel-wide browser window and zoom to 110%.

## Script

### 0:00–0:25 · The problem (tab 1: Cases)

Point at the **ANSEM** row.

> "In November, ANSEM fell 32% in two hours. The biggest seller dumped 6.1 million tokens straight into the pool and got $121,000. Quoted prices are not what a large holder receives. Fair-Exit Desk prices the exit honestly and gives sellers an auction instead of a dump."

Scroll briefly to **Caveats**.

> "The caveats say what this data can't prove."

### 0:25–1:00 · Price the block (tab 2: desk)

Click **Recorded ANSEM** (or click **Price the block** if `pnpm api` is running). Expand **How we priced this**.

> "For a $1 million ANSEM sale, the admitted pools return about $236,600, about 24 cents on the dollar. Jupiter's best route says $236,459, within 0.06%."

Hover the **$1M** point on the chart. Then scroll to **Rejected pools**.

> "We found 2,734 pools and admitted two. Every rejection has a reason. Copycat ANSEM/USDC pools claiming $260 and $316 million in reserves are filtered because they don't contain the real mint. When our curve and Jupiter disagree by more than 5%, the desk flags it."

Point at **Inputs SHA-256** and the **Data: CoinGecko** label.

### 1:00–1:35 · Seller flow (tab 2, then the terminal)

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

- Settled certificate: https://uiriamuzu.github.io/fair-exit-desk-demo/view-certificate/?lot=AbVhUN4Yt9aUqCrsqQ8wGXSTG58RAtsW14JNNWAFDbCc
- Pause transaction from an earlier run: https://explorer.solana.com/tx/1bshZGFrYh9j64qMaPaZRQW4S1X6dS86BhJpuDqAbzTU69du2ngg4eUWip5JyRh3Xxz7zNbYsWVgX4M1Hfb2X4M?cluster=devnet
- Settlement with memo: https://explorer.solana.com/tx/4ur91RWefzb1vJGMYYSrriQBH2M7dYC7gGc5ECCruv1XhEmfPwE8JTwedYtyc8yse6ePR4geFFS1AinAbPdCnkKj?cluster=devnet
