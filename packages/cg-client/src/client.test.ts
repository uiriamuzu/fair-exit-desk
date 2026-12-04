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
