import Fastify from "fastify";
import { crossCheck, USDC } from "./jupiter";
import { PublicKey, Connection } from "@solana/web3.js";
import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { CoinGecko } from "@fair-exit/cg-client";
import { PoolReader } from "@fair-exit/pool-reader";
import {
  DepthEngine,
  report,
  anchor,
  bestRoute,
  sellPlan,
  hourlyVolatilityPct,
  rules,
} from "@fair-exit/depth-engine";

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
  type Snapshot = Awaited<ReturnType<DepthEngine["snapshot"]>>;
  type Check = (atoms: string | null, model: number | null | undefined) => ReturnType<typeof crossCheck>;
  // Dump now versus equal chunks over 24 hours, each chunk priced at today's best
  // route for its size, with price risk from the reference pool's hourly candles.
  async function plan(s: Snapshot, r: ReturnType<typeof report>, check: Check) {
    const { tokenAmount } = r.reserve;
    if (!tokenAmount || !r.referenceUsd || !r.reserve.best) return null;
    const lotUsd = tokenAmount * r.referenceUsd;
    const chunked = report(s, undefined, rules.plan.chunks.map((n) => lotUsd / n));
    const pool = s.pools.find((p) => p.address === r.referencePool);
    const [checks, candles] = await Promise.all([
      Promise.all(chunked.curve.map((row) => check(row.atoms, row.quote?.usdOut))),
      pool
        ? market
            .ohlcv(pool.address, pool.side, s.asOf, rules.plan.volatilityCandles, "hour")
            .catch(() => null)
        : null,
    ]);
    const volume = s.pools.reduce((sum, p) => sum + (p.evidence.volume24 ?? 0), 0);
    return sellPlan(
      lotUsd,
      [
        { chunks: 1, hours: 0, best: r.reserve.best },
        ...rules.plan.chunks.map((chunks, i) => ({
          chunks,
          hours: rules.plan.hours,
          best: bestRoute(chunked.curve[i].quote?.usdOut, checks[i]),
        })),
      ],
      candles ? hourlyVolatilityPct(candles) : null,
      volume > 0 ? volume / 24 : null,
    );
  }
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
        const result = anchor(output, { curve, lot });
        result.plan = await plan(snapshot, result, check);
        return result;
      },
    );
  }
  return app;
}
