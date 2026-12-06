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
