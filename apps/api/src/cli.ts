import { createApi } from "./api";
const [mint, amount] = process.argv.slice(2).filter((a) => a !== "--json");
if (!mint) {
  console.error("Usage: pnpm depth <mint> [whole-token amount]");
  process.exit(2);
}
const api = createApi();
try {
  const response = await api.inject({
    url:
      "/depth/" +
      encodeURIComponent(mint) +
      (amount ? "?amount=" + encodeURIComponent(amount) : ""),
  });
  if (response.statusCode !== 200)
    throw new Error(response.json().message ?? response.json().error);
  const data = response.json();
  console.log(
    data.attribution +
      " | " +
      mint +
      " | " +
      new Date(data.asOf * 1000).toISOString(),
  );
  for (const pool of data.howWePricedThis.pools)
    console.log(
      pool.address,
      pool.name,
      pool.reasons.length ? "REJECTED " + pool.reasons.join(", ") : "ADMITTED",
    );
  console.log(
    data.coverage,
    "| excluded pools:",
    data.excludedLiquidity.length,
  );
  if (process.argv.includes("--json"))
    console.log("REPORT " + JSON.stringify(data));
  console.table(
    data.curve.map(
      (row: {
        sizeUsd: number;
        jupiter: import("@fair-exit/depth-engine").CrossCheck;
        quote: {
          usdOut: number;
          effectivePrice: number;
          slippagePct: number;
          poolsUsed: { address: string }[];
        } | null;
      }) => ({
        sizeUsd: row.sizeUsd,
        usdOut: row.quote?.usdOut ?? null,
        jupiterUSDC: row.jupiter.usdcOut,
        jupiterUSD: row.jupiter.usdOut,
        differencePct: row.jupiter.differencePct,
        exceeds5pct: row.jupiter.flag,
        jupiterStatus: row.jupiter.reason,
        effectivePrice: row.quote?.effectivePrice ?? null,
        slippagePct: row.quote?.slippagePct ?? null,
        poolsUsed:
          row.quote?.poolsUsed.map((p) => p.address).join(", ") ?? null,
      }),
    ),
  );
  console.log(
    JSON.stringify(
      {
        referenceUsd: data.referenceUsd,
        health: data.health,
        reserve: data.reserve,
        inputsHash: data.howWePricedThis.inputsHash,
      },
      null,
      2,
    ),
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : "Depth request failed");
  process.exitCode = 1;
} finally {
  await api.close();
}
