import { it, expect, vi } from "vitest";
import { CoinGecko } from "./index";
it("counts attempts, retries throttling and caches successful HTTP responses", async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(Response.json({ data: [] }));
  const wait = vi.fn(async () => {});
  const client = new CoinGecko("unit-test", fetcher, 10000, wait);
  await client.searchPools("fixture");
  await client.searchPools("fixture");
  expect(client.requests).toBe(2);
  expect(wait).toHaveBeenCalledOnce();
  expect(new URL(String(fetcher.mock.calls[0][0])).hostname).toBe(
    "pro-api.coingecko.com",
  );
});
it("walks all trades cursors and includes anomalous trades in the sample", async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({
        data: [{ attributes: { is_anomalous: true } }],
        meta: { next_cursor: "opaque" },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ data: [], meta: { next_cursor: null } }),
    );
  expect(
    await new CoinGecko("unit-test", fetcher).trades("pool", 1, 2),
  ).toEqual([{ is_anomalous: true }]);
  const url = new URL(String(fetcher.mock.calls[1][0]));
  expect(url.searchParams.get("include_anomalous")).toBe("true");
  expect(url.searchParams.get("cursor")).toBe("opaque");
});
it("stops token pool paging at the cap and reports that more pages exist", async () => {
  const mint = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
  const page = (n: number) => ({
    type: "pool",
    id: "p" + n,
    attributes: {
      address: "pool" + n, name: "X / USDC", pool_created_at: null, reserve_in_usd: 1,
      volume_usd: { h24: 1, h1: 1 }, base_token_price_usd: 1, quote_token_price_usd: 1, pool_fee_percentage: null,
    },
    relationships: {
      base_token: { data: { id: "solana_" + mint } },
      quote_token: { data: { id: "solana_q" } },
      dex: { data: { id: "raydium" } },
    },
  });
  const fetcher = vi.fn<typeof fetch>(async (url) =>
    Response.json({ data: [page(Number(new URL(String(url)).searchParams.get("page")))] }),
  );
  const pools = await new CoinGecko("unit-test", fetcher).tokenPools(mint, 5);
  expect(pools).toHaveLength(5);
  expect(pools.truncated).toBe(true);
  expect(pools.pagesRead).toBe(5);
  expect(new URL(String(fetcher.mock.calls[0][0])).searchParams.get("sort")).toBe("h24_volume_usd_liquidity_desc");
});
