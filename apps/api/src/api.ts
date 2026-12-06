import Fastify from "fastify";
import { crossCheck, USDC } from "./jupiter";
import { PublicKey, Connection } from "@solana/web3.js";
import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { CoinGecko } from "@fair-exit/cg-client";
import { PoolReader } from "@fair-exit/pool-reader";
import { DepthEngine, report, anchor } from "@fair-exit/depth-engine";

export function createApi() {
  config({
    path: fileURLToPath(new URL("../../../.env", import.meta.url)),
    quiet: true,
  });
  const market = new CoinGecko(process.env.CG_API_KEY ?? "");
  const rpc = new Connection(
    process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
    "confirmed",
  );
  const engine = new DepthEngine(market, new PoolReader(rpc));
  const app = Fastify({ logger: false });
  app.get<{ Querystring: Record<string, string> }>(
    "/case-data",
    async (req) => {
      const { path, ...params } = req.query;
      return market.caseData(path, params);
    },
  );
  for (const path of ["depth", "health", "reserve"]) {
    app.get<{ Params: { mint: string }; Querystring: { amount?: string } }>(
      "/" + path + "/:mint",
      async (req, reply) => {
        const { mint } = req.params;
        try {
          if (new PublicKey(mint).toBase58() !== mint) throw new Error();
        } catch {
          return reply.code(400).send({ error: "Invalid Solana mint" });
        }
        const amount =
          req.query.amount === undefined ? undefined : Number(req.query.amount);
        if (
          (path === "reserve" && amount === undefined) ||
          (amount !== undefined && (!Number.isFinite(amount) || amount <= 0))
        )
          return reply
            .code(400)
            .send({ error: "Supply a positive finite token amount" });
        const snapshot = await engine.snapshot(mint);
        const output = report(snapshot, amount);
        if (path === "health")
          return {
            mint,
            health: output.health,
            flags: output.flags,
            coverage: output.healthCoverage,
            attribution: output.attribution,
          };
        // Without a token/USDC pool, take USDC/USD from CoinGecko's onchain price.
        const usdcUsd =
          snapshot.usdcUsd ??
          (await market.tokenPriceUsd(USDC).catch(() => null));
        const check = (atoms: string | null, model: number | null | undefined) =>
          crossCheck(mint, atoms, model ?? null, usdcUsd);
        const [curve, lot] = await Promise.all([
          Promise.all(output.curve.map((row) => check(row.atoms, row.quote?.usdOut))),
          check(output.reserve.atoms, output.reserve.dumpValueUsd),
        ]);
        return anchor(output, { curve, lot });
      },
    );
  }
  return app;
}
