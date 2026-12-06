import { parseArgs } from "node:util";
import { config } from "dotenv";
import { Connection } from "@solana/web3.js";
import { CoinGecko } from "@fair-exit/cg-client";
import { PoolReader } from "@fair-exit/pool-reader";
import { DepthEngine, report } from "@fair-exit/depth-engine";
import { postDevnet } from "./feed";
import { mainnetProposals } from "./proposals";
const { values, positionals } = parseArgs({
  options: { network: { type: "string" }, pool: { type: "string" } },
  allowPositionals: true,
});
if (values.network === "mainnet-read" && positionals.length) {
  config({ path: ".env", quiet: true });
  const engine = new DepthEngine(
    new CoinGecko(process.env.CG_API_KEY ?? ""),
    new PoolReader(
      new Connection(
        process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
      ),
    ),
  );
  for (const mint of positionals) {
    const s = await engine.snapshot(mint);
    console.log(
      JSON.stringify({ pricing: report(s), proposals: mainnetProposals(s) }),
    );
  }
} else if (values.network === "devnet" && values.pool) {
  console.log(JSON.stringify(await postDevnet(values.pool), null, 2));
} else {
  throw new Error(
    "Use --network mainnet-read <mint> [...] or --network devnet --pool <devnet-pool>",
  );
}
