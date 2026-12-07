import { expect, test } from "vitest";
import { bestRoute } from "./index";
const jup = (usdOut: number | null) => ({ atoms: "1", usdcOut: usdOut, usdOut, differencePct: null, flag: null, reason: null });
test("the best route is Jupiter when it beats the vetted pools, with the vetted share explained", () => {
  expect(bestRoute(14140.56, jup(91012.25))).toEqual({ usd: 91012.25, source: "jupiter", vettedSharePct: expect.closeTo(15.54, 2) });
});
test("the vetted pools win when Jupiter returns less or nothing", () => {
  expect(bestRoute(236608.8, jup(236459.05))).toMatchObject({ usd: 236608.8, source: "vetted pools", vettedSharePct: 100 });
  expect(bestRoute(500, jup(null))).toEqual({ usd: 500, source: "vetted pools", vettedSharePct: null });
});
test("no estimate at all stays missing instead of zero", () => {
  expect(bestRoute(null, null)).toEqual({ usd: null, source: null, vettedSharePct: null });
  expect(bestRoute(undefined, jup(1000))).toEqual({ usd: 1000, source: "jupiter", vettedSharePct: null });
});
import { twap } from "./index";
const end = 1_800_000_000 - (1_800_000_000 % 60);
const candle = (minutesAgo: number, close: number) => [end - 60 * minutesAgo, close, close, close, close, 1];
test("a full window of minute closes averages them", () => {
  expect(twap(Array.from({ length: 30 }, (_, i) => candle(30 - i, 1)), end, 30, 5)).toBe(1);
});
test("quiet minutes carry the previous close forward", () => {
  // Price 1 for the first 20 minutes, then a trade at 2 that holds for the last 10.
  const c = [candle(40, 1), candle(30, 1), candle(25, 1), candle(22, 1), candle(21, 1), candle(10, 2)];
  expect(twap(c, end, 30, 5)).toBeCloseTo((20 * 1 + 10 * 2) / 30, 10);
});
test("too few traded minutes in the window gives no TWAP", () => {
  expect(twap([candle(3, 1), candle(2, 1)], end, 30, 5)).toBeNull();
  expect(twap(Array.from({ length: 10 }, (_, i) => candle(60 - i, 1)), end, 30, 5)).toBeNull();
});
import { hourlyVolatilityPct, sellPlan } from "./index";
test("hourly volatility is the sample deviation of log returns, and needs enough candles", () => {
  const up = (i: number) => [i * 3600, 0, 0, 0, i % 2 ? 1.1 : 1, 0];
  expect(hourlyVolatilityPct(Array.from({ length: 12 }, (_, i) => up(i)))).toBeCloseTo(100 * Math.log(1.1) * Math.sqrt(12 / 11), 6);
  expect(hourlyVolatilityPct(Array.from({ length: 5 }, (_, i) => up(i)))).toBeNull();
});
test("a sell plan compares chunked proceeds with the dump and states price risk", () => {
  const best = (usd: number | null) => ({ usd, source: usd === null ? null : ("jupiter" as const), vettedSharePct: null });
  const plan = sellPlan(100000, [
    { chunks: 1, hours: 0, best: best(80000) },
    { chunks: 4, hours: 24, best: best(23000) },
    { chunks: 24, hours: 24, best: best(null) },
  ], 3, 50000);
  expect(plan.rows[0]).toMatchObject({ proceedsUsd: 80000, vsDumpPct: 0, priceRiskPct: 0, hourlyVolumeSharePct: 200 });
  expect(plan.rows[1].proceedsUsd).toBe(92000);
  expect(plan.rows[1].vsDumpPct).toBeCloseTo(15, 9);
  expect(plan.rows[1].priceRiskPct).toBeCloseTo(3 * Math.sqrt(8), 9);
  expect(plan.rows[2]).toMatchObject({ proceedsUsd: null, vsDumpPct: null });
});
