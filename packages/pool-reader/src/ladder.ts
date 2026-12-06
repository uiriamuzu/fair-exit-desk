import { PublicKey, type Connection } from "@solana/web3.js";
import {
  getTickArrayAddress,
  getWhirlpoolDecoder,
  getFixedTickArrayDecoder,
  getDynamicTickArrayDecoder,
  DYNAMIC_TICK_ARRAY_DISCRIMINATOR,
  WHIRLPOOL_PROGRAM_ADDRESS,
} from "@orca-so/whirlpools-client";
import { tickIndexToSqrtPrice } from "@orca-so/whirlpools-core";
import {
  ClmmConfigLayout,
  PoolInfoLayout,
  TickArrayLayout,
  TickUtil,
  getPdaTickArrayAddress,
  CLMM_PROGRAM_ID,
  TICK_ARRAY_SIZE,
} from "@raydium-io/raydium-sdk-v2";
import { createRequire } from "node:module";
import BN from "bn.js";
import type { Snapshot } from "./index";
import type { LbPair, BinArray } from "@meteora-ag/dlmm";
const sdk = createRequire(import.meta.url)(
  "@meteora-ag/dlmm",
) as typeof import("@meteora-ag/dlmm") &
  typeof import("@meteora-ag/dlmm").default;
export const dlmmId = new PublicKey(sdk.LBCLMM_PROGRAM_IDS["mainnet-beta"]);
export const dlPair = (rpc: Connection, data: Buffer) =>
  sdk.decodeAccount<LbPair>(sdk.createProgram(rpc), "lbPair", data);
export type Segment = {
  capacity: number;
  price: number;
  virtualInput?: number;
};
type Tick = { index: number; net: bigint };
const range = 12;
const asNumber = (x: { toString(): string }) => Number(x.toString());
export function tickSegments(
  root: bigint,
  liq: bigint,
  current: number,
  ticks: Tick[],
  boundary: number,
  sellA: boolean,
  decIn: number,
  decOut: number,
  feeIn: number,
  feeOut: number,
  sqrtAt: (i: number) => bigint,
) {
  const result: Segment[] = [];
  const ordered = ticks
    .filter((t) => (sellA ? t.index <= current : t.index > current))
    .sort((a, b) => (sellA ? b.index - a.index : a.index - b.index));
  for (const t of [...ordered, { index: boundary, net: 0n }]) {
    const end = sqrtAt(t.index),
      a = Number(root) / 2 ** 64,
      b = Number(end) / 2 ** 64;
    if (liq < 0n) throw Error("Invalid tick liquidity");
    if (liq > 0n && root !== end) {
      const virtualInput =
        (Number(liq) * (sellA ? 1 / a : a)) / 10 ** decIn / (1 - feeIn);
      const capacity = virtualInput * (sellA ? (a - b) / b : (b - a) / a);
      const price =
        (sellA ? a * a : 1 / (a * a)) *
        10 ** (decIn - decOut) *
        (1 - feeIn) *
        (1 - feeOut);
      if (!(
        capacity > 0 &&
        Number.isFinite(capacity) &&
        price > 0 &&
        Number.isFinite(price)
      ))
        throw Error("Invalid tick interval");
      result.push({ capacity, price, virtualInput });
    }
    liq += sellA ? -t.net : t.net;
    root = end;
  }
  return result;
}
type BinArgs = Parameters<typeof sdk.swapExactInQuoteAtBin>;
// One DLMM bin as a constant-price segment: the full bin drained at once, fees included.
export function binSegment(
  bin: BinArgs[0],
  binStep: number,
  parameters: BinArgs[2],
  variable: BinArgs[3],
  sellA: boolean,
  limits: boolean,
  feeOnInput: boolean,
  decIn: number,
  decOut: number,
): Segment | null {
  const q = sdk.swapExactInQuoteAtBin(
    bin,
    binStep,
    parameters,
    variable,
    new BN("18446744073709551615"),
    sellA,
    limits,
    feeOnInput,
  );
  const capacity = asNumber(q.amountIn) / 10 ** decIn,
    output = asNumber(q.amountOut) / 10 ** decOut;
  return capacity > 0 && output > 0 ? { capacity, price: output / capacity } : null;
}
export async function readLadder(rpc: Connection, s: Snapshot, mint: string) {
  const pool = new PublicKey(s.address),
    owner = new PublicKey(s.program),
    sellA = s.mintA === mint;
  const seed = await rpc.getAccountInfo(pool, "confirmed");
  if (!seed || !seed.owner.equals(owner)) throw Error("Pool unavailable");
  const orca = s.program === WHIRLPOOL_PROGRAM_ADDRESS,
    dlmm = owner.equals(dlmmId);
  const whirl = orca ? getWhirlpoolDecoder().decode(seed.data) : null;
  const ray = owner.equals(CLMM_PROGRAM_ID)
    ? PoolInfoLayout.decode(seed.data)
    : null;
  const lb = dlmm ? dlPair(rpc, seed.data) : null;
  const spacing = whirl?.tickSpacing ?? ray?.tickSpacing ?? 1;
  const width = lb
    ? sdk.MAX_BIN_ARRAY_SIZE.toNumber()
    : spacing * (orca ? 88 : TICK_ARRAY_SIZE);
  const current = whirl?.tickCurrentIndex ?? ray?.tickCurrent ?? lb?.activeId;
  if (current === undefined) throw Error("Unsupported concentrated pool");
  const start = Math.floor(current / width) * width;
  const starts = Array.from(
    { length: range },
    (_, i) => start + (sellA ? -i : i) * width,
  );
  const keys = await Promise.all(
    starts.map(async (n) =>
      lb
        ? sdk.deriveBinArray(pool, new BN(n / width), owner)[0]
        : orca
          ? new PublicKey(
              (
                await getTickArrayAddress(
                  pool.toBase58() as NonNullable<typeof whirl>["tokenMintA"],
                  n,
                )
              )[0],
            )
          : getPdaTickArrayAddress(owner, pool, n).publicKey,
    ),
  );
  const read = await rpc.getMultipleAccountsInfoAndContext(
    [pool, ...keys, ...(ray ? [ray.configId] : [])],
    { commitment: "confirmed", minContextSlot: s.slot },
  );
  const [state, ...arrays] = read.value;
  if (!state || !state.owner.equals(owner))
    throw Error("Pool unavailable at tick snapshot");
  const da = sellA ? s.decimalsA : s.decimalsB,
    db = sellA ? s.decimalsB : s.decimalsA;
  const ticks: Tick[] = [];
  let segments: Segment[] = [];
  const boundary = Math.max(
    -443636,
    Math.min(443636, starts[range - 1] + (sellA ? 0 : width)),
  );
  const assertWindow = (i: number) => {
    if (Math.floor(i / width) * width !== start)
      throw Error("Active tick array changed during read");
  };
  if (lb) {
    const pair = dlPair(rpc, state.data);
    assertWindow(pair.activeId);
    const activation = pair.activationType === 0 ? read.context.slot : Math.floor(Date.now()/1000);
    if (pair.status !== 0 || ([1,2].includes(pair.pairType) && pair.activationPoint.gt(new BN(activation))))
      throw Error("DLMM swaps disabled or awaiting public activation");
    const variable = { ...pair.vParameters },
      timestamp = Math.floor(Date.now() / 1000);
    sdk.updateReference(pair.activeId, variable, pair.parameters, timestamp);
    const limits = sdk.isSupportLimitOrder(pair),
      feeOnInput = sdk.getFeeMode(pair, sellA).feeOnInput;
    for (const [k, info] of arrays.entries()) {
      if (!info) continue;
      if (!info.owner.equals(owner)) throw Error("Wrong bin-array owner");
      const bins = sdk.decodeAccount<BinArray>(
        sdk.createProgram(rpc),
        "binArray",
        info.data,
      );
      if (
        !bins.lbPair.equals(pool) ||
        asNumber(bins.index) * width !== starts[k]
      )
        throw Error("Wrong bin array");
      const ids = bins.bins
        .map((_, i) => starts[k] + i)
        .filter((i) => (sellA ? i <= pair.activeId : i >= pair.activeId));
      if (sellA) ids.reverse();
      for (const i of ids) {
        const bin = sdk.getBinFromBinArray(i, bins);
        if (sdk.getBinMaxAmountOut(bin, sellA, limits).isZero()) continue;
        sdk.updateVolatilityAccumulator(variable, pair.parameters, i);
        const segment = binSegment(bin, pair.binStep, pair.parameters, variable, sellA, limits, feeOnInput, da, db);
        if (segment) segments.push(segment);
      }
    }
  } else {
    let root: bigint,
      liquidity: bigint,
      index: number,
      feeIn = 0,
      feeOut = 0;
    if (whirl) {
      const p = getWhirlpoolDecoder().decode(state.data);
      assertWindow(p.tickCurrentIndex);
      if (Buffer.from(p.feeTierIndexSeed).readUInt16LE() !== p.tickSpacing)
        throw Error("Adaptive Whirlpool fee requires oracle");
      root = p.sqrtPrice;
      liquidity = p.liquidity;
      index = p.tickCurrentIndex;
      feeIn = p.feeRate / 1e6;
      for (const [k, info] of arrays.entries()) {
        if (!info) continue;
        if (!info.owner.equals(owner)) throw Error("Wrong tick-array owner");
        const dynamic = info.data
          .subarray(0, 8)
          .equals(DYNAMIC_TICK_ARRAY_DISCRIMINATOR);
        const data = dynamic
          ? getDynamicTickArrayDecoder().decode(info.data)
          : getFixedTickArrayDecoder().decode(info.data);
        if (data.whirlpool !== s.address || data.startTickIndex !== starts[k])
          throw Error("Wrong Whirlpool tick array");
        data.ticks.forEach((t, i) => {
          const init =
            "__kind" in t
              ? t.__kind === "Initialized"
                ? t.fields[0]
                : null
              : t.initialized
                ? t
                : null;
          if (init)
            ticks.push({
              index: starts[k] + i * spacing,
              net: init.liquidityNet,
            });
        });
      }
    } else {
      const p = PoolInfoLayout.decode(state.data);
      assertWindow(p.tickCurrent);
      if (
        p.status & 16 ||
        p.dynamicFeeInfo.dynamicFeeControl ||
        Number(p.startTime.toString()) > Date.now() / 1000
      )
        throw Error("Disabled, unopened or dynamic-fee Raydium CLMM");
      const config = arrays.pop();
      if (!config?.owner.equals(owner) || !ray!.configId.equals(p.configId))
        throw Error("Wrong Raydium configuration");
      const fee = ClmmConfigLayout.decode(config.data).tradeFeeRate / 1e6;
      if (p.feeOn === 0 || p.feeOn === (sellA ? 1 : 2)) feeIn = fee;
      else feeOut = fee;
      root = BigInt(p.sqrtPriceX64.toString());
      liquidity = BigInt(p.liquidity.toString());
      index = p.tickCurrent;
      for (const [k, info] of arrays.entries()) {
        if (!info) continue;
        if (!info.owner.equals(owner)) throw Error("Wrong tick-array owner");
        const data = TickArrayLayout.decode(info.data);
        if (!data.poolId.equals(pool) || data.startTickIndex !== starts[k])
          throw Error("Wrong Raydium tick array");
        for (const t of data.ticks) {
          if (!t.ordersAmount.isZero() || !t.partFilledOrdersRemaining.isZero())
            throw Error("Raydium limit-order tick requires order simulation");
          if (!t.liquidityGross.isZero())
            ticks.push({
              index: t.tick,
              net: BigInt(t.liquidityNet.toString()),
            });
        }
      }
    }
    segments = tickSegments(
      root,
      liquidity,
      index,
      ticks,
      boundary,
      sellA,
      da,
      db,
      feeIn,
      feeOut,
      (i) =>
        orca
          ? tickIndexToSqrtPrice(i)
          : BigInt(TickUtil.getSqrtPriceAtTick(i).toString()),
    );
  }
  if (!segments.length)
    throw Error("No executable liquidity inside fetched arrays");
  return {
    slot: read.context.slot,
    arrays: keys.map((k) => k.toBase58()),
    segments,
  };
}
