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
