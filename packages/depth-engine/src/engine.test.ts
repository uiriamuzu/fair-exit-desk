import { test, expect, vi } from "vitest";
import { split, proceeds, inputsHash } from "./curve";
import { DepthEngine, reject, classify, report } from "./index";
import type { Pool } from "@fair-exit/cg-client";
const v = { address: "A", tokens: 100, quoteUsd: 200, feeIn: 0, feeOut: 0 };

test("constant product conserves k, includes fees on the specified side", () => {
  expect(proceeds(v, 100)).toBe(100);
  expect(proceeds({ ...v, feeOut: 0.01 }, 100)).toBe(99);
  expect(proceeds({ ...v, feeIn: 0.01 }, 100)).toBeCloseTo((200 * 99) / 199);
  expect(split([], 100)).toBeNull();
});
test("equal marginal prices maximize total proceeds", () => {
  const b = { ...v, address: "B", tokens: 200, quoteUsd: 400 };
  const q = split([v, b, { ...v, address: "C", quoteUsd: 10 }], 150)!;
  expect(q.poolsUsed.map((p) => p.tokens)).toEqual([50, 100]);
  expect(q.usdOut).toBeGreaterThan(proceeds(v, 150));
  expect(q.usdOut).toBeGreaterThan(proceeds(b, 150));
  expect(split([b, v], 150)).toEqual(q);
});
test("all admission thresholds and missing risk evidence", () => {
  const clean = {
    score: 80,
    ageHours: 72,
    reserveUsd: 100,
    volume24: 50,
    anomalyShare: 0,
    removedShare: 0,
  };
  expect(reject(clean)).toEqual([]);
  for (const delta of [
    { score: 3 },
    { ageHours: 4 },
    { volume24: 0 },
    { anomalyShare: 0.8 },
    { removedShare: 0.9 },
    { anomalyShare: null },
  ])
    expect(reject({ ...clean, ...delta })).toHaveLength(1);
});
test("digest ignores object key order and commits the slot and reserves", () => {
  expect(inputsHash({ slot: 1, raw: "4" })).toBe(
    inputsHash({ raw: "4", slot: 1 }),
  );
  expect(inputsHash({ slot: 1, raw: "4" })).not.toBe(
    inputsHash({ slot: 2, raw: "4" }),
  );
  expect(inputsHash({ slot: 1, raw: "4" })).not.toBe(
    inputsHash({ slot: 1, raw: "5" }),
  );
});
test("classifies removal velocity, volume decay and reserve trend", () => {
  expect(classify(0, 1, 1)).toBe("ACTIVE");
  expect(classify(0.11, 1, 1)).toBe("THINNING");
  expect(classify(0, 0.18, 1)).toBe("DISTRESSED");
  expect(classify(0, 1, 0.04)).toBe("DEAD");
});
test("copycat mints stay out of the snapshot and reserve audit", async () => {
  const now = 1800000000;
  const pool = (mint: string): Pool => ({
    attributes: {
      address: mint,
      name: "Identical ticker",
      pool_created_at: "2020-01-01T00:00:00Z",
      reserve_in_usd: 2000,
      volume_usd: { h1: 10, h24: 240 },
      base_token_price_usd: 1,
      quote_token_price_usd: 1,
      pool_fee_percentage: null,
    },
    relationships: {
      base_token: { data: { id: "solana_" + mint } },
      quote_token: {
        data: { id: "solana_So11111111111111111111111111111111111111112" },
      },
      dex: { data: { id: "pumpswap" } },
    },
  });
  const market = {
    tokenPools: async () => [pool("copy"), pool("real")],
    tokenInfo: async () => ({
      address: "real",
      gt_score: 80,
      decimals: 6,
      mint_authority: "yes",
      freeze_authority: "no",
    }),
    trades: async () => [{ is_anomalous: false }],
    liquidityEvents: async () => [],
    ohlcv: async () =>
      Array.from(
        { length: 30 },
        (_, i) =>
          [now - 60 * (30 - i), 1, 1, 1, 1, 10] as [
            number,
            number,
            number,
            number,
            number,
            number,
          ],
      ),
  };
  const read = vi.fn(async () => ({
    address: "real",
    program: "test",
    kind: "constant-product" as const,
    slot: 1,
    mintA: "real",
    mintB: "So11111111111111111111111111111111111111112",
    decimalsA: 0,
    decimalsB: 0,
    rawA: "1000",
    rawB: "1000",
    reserveA: 1000,
    reserveB: 1000,
    spotBPerA: 1,
    feeIn: 0,
    feeOut: 0,
  }));
  const r = report(
    await new DepthEngine(
      market,
      { read, lastLpActivity: vi.fn() },
      () => now,
    ).snapshot("real"),
    100,
  );
  expect(r.howWePricedThis.poolsFound).toBe(1);
  expect(read).toHaveBeenCalledExactlyOnceWith("real", "real");
  expect(r.flags).toContain("mint authority: yes");
  expect(r.reserve.suggestedUsd).toBeCloseTo((1000 * 100) / 1100);
  expect(r.referenceUsd).toBe(1);
});
