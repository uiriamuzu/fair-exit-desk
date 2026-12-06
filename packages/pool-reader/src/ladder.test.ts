// Concentrated-liquidity depth maths checked against closed-form CLMM swaps and the Meteora SDK.
import { expect, test } from "vitest";
import { createRequire } from "node:module";
import BN from "bn.js";
import { tickIndexToSqrtPrice } from "@orca-so/whirlpools-core";
import { TickUtil } from "@raydium-io/raydium-sdk-v2";
import { split } from "../../depth-engine/src/curve";
import { tickSegments, binSegment } from "./ladder";
const dlmm = createRequire(import.meta.url)("@meteora-ag/dlmm");
const sdk = dlmm.getQPriceFromId ? dlmm : dlmm.default;
const orca = (i: number) => tickIndexToSqrtPrice(i);
const ray = (i: number) => BigInt(TickUtil.getSqrtPriceAtTick(i).toString());
const f = (x: bigint) => Number(x) / 2 ** 64;
const L = 10n ** 12n;
const venue = (segments: ReturnType<typeof tickSegments>) => ({
  address: "clmm", tokens: 0, quoteUsd: 0, feeIn: 0, feeOut: 0, segments,
});

test("Orca and Raydium tick maths agree on sqrt prices", () => {
  for (const i of [-50000, -1000, 0, 1, 777, 50000])
    expect(f(orca(i)) / f(ray(i))).toBeCloseTo(1, 9);
});

test("selling token A across one Whirlpool range matches the closed-form swap", () => {
  const sa = f(orca(0)), sb = f(orca(-1000));
  const parts = tickSegments(orca(0), L, 0, [], -1000, true, 6, 6, 0, 0, orca);
  const dx = (Number(L) * (1 / sb - 1 / sa)) / 1e6, dy = (Number(L) * (sa - sb)) / 1e6;
  expect(parts).toHaveLength(1);
  expect(parts[0].capacity / dx).toBeCloseTo(1, 9);
  // Draining the full range returns exactly the quote liquidity it holds.
  expect(split([venue(parts)], parts[0].capacity * (1 - 1e-12))!.usdOut / dy).toBeCloseTo(1, 6);
  // A partial sell follows the CLMM invariant: sqrtP' = L*sqrtP / (L + dx*sqrtP).
  const half = dx / 2, next = (Number(L) * sa) / (Number(L) + half * 1e6 * sa);
  expect(split([venue(parts)], half)!.usdOut / ((Number(L) * (sa - next)) / 1e6)).toBeCloseTo(1, 6);
});

test("selling token B through a Raydium CLMM applies the input fee and gains liquidity at a crossed tick", () => {
  const fee = 0.0025;
  const parts = tickSegments(ray(0), L, 0, [{ index: 600, net: L }], 1200, false, 6, 6, fee, 0, ray);
  expect(parts).toHaveLength(2);
  const [s0, s6, s12] = [0, 600, 1200].map((i) => f(ray(i)));
  // Input needed per range is L * (sqrtB - sqrtA), grossed up for the fee on input.
  expect(parts[0].capacity / ((Number(L) * (s6 - s0)) / 1e6 / (1 - fee))).toBeCloseTo(1, 9);
  expect(parts[1].capacity / ((2 * Number(L) * (s12 - s6)) / 1e6 / (1 - fee))).toBeCloseTo(1, 9);
  const out = ((Number(L) * (1 / s0 - 1 / s6)) + 2 * Number(L) * (1 / s6 - 1 / s12)) / 1e6;
  const total = parts[0].capacity + parts[1].capacity;
  expect(split([venue(parts)], total * (1 - 1e-12))!.usdOut / out).toBeCloseTo(1, 6);
});

test("a DLMM bin becomes one constant-price segment net of the trading fee", () => {
  const binStep = 25, id = 120;
  const price = sdk.getQPriceFromId(new BN(id), new BN(binStep));
  const bin = {
    amountX: new BN(0), amountY: new BN(5_000_000_000), price,
    liquiditySupply: new BN(1), rewardPerTokenStored: [new BN(0), new BN(0)],
    feeAmountXPerTokenStored: new BN(0), feeAmountYPerTokenStored: new BN(0),
    amountXIn: new BN(0), amountYIn: new BN(0),
  };
  // Base fee = baseFactor * binStep * 10 * 10^power / 1e9 = 0.25%.
  const parameters = { baseFactor: 10000, baseFeePowerFactor: 0, variableFeeControl: 0, protocolShare: 0 };
  const variable = { volatilityAccumulator: 0 };
  const seg = binSegment(bin as never, binStep, parameters as never, variable as never, true, false, true, 6, 6)!;
  const p = (1 + binStep / 10000) ** id;
  expect(seg.price / (p * (1 - 0.0025))).toBeCloseTo(1, 4);
  expect((seg.capacity * seg.price) / 5000).toBeCloseTo(1, 5);
  // Constant price: half the bin returns half the quote.
  expect(split([{ address: "bin", tokens: 0, quoteUsd: 0, feeIn: 0, feeOut: 0, segments: [seg] }], seg.capacity / 2)!.usdOut).toBeCloseTo(2500, 2);
  // An empty bin contributes nothing.
  expect(binSegment({ ...bin, amountY: new BN(0) } as never, binStep, parameters as never, variable as never, true, false, true, 6, 6)).toBeNull();
});
