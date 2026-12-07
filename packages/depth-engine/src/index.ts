import type { CoinGecko, Pool } from "@fair-exit/cg-client";
import type { PoolReader, Snapshot } from "@fair-exit/pool-reader";
import { rules } from "./config";
import { split, inputsHash, type Venue } from "./curve";
export { rules, split, inputsHash };
export type Health = "ACTIVE" | "THINNING" | "DISTRESSED" | "DEAD";
export interface Evidence {
  ageHours: number | null;
  score: number | null;
  reserveUsd: number | null;
  volume24: number | null;
  anomalyShare?: number | null;
  removedShare?: number | null;
}
export function reject(e: Evidence) {
  const reasons: string[] = [];
  if (e.ageHours === null || e.ageHours < rules.minAgeHours)
    reasons.push("Pool age below minimum or missing");
  if (e.score === null || e.score < rules.minScore)
    reasons.push("GeckoTerminal score below floor or missing");
  if (
    e.volume24 === null ||
    e.reserveUsd === null ||
    e.reserveUsd <= 0 ||
    e.reserveUsd > rules.maxReserveVolume * e.volume24
  )
    reasons.push("Implausible or missing reserve relative to 24h volume");
  if (e.anomalyShare === null || (e.anomalyShare ?? 0) > rules.maxAnomalyShare)
    reasons.push("Anomalous trade share excessive or unavailable");
  if (e.removedShare === null || (e.removedShare ?? 0) > rules.maxRemovalShare)
    reasons.push("24h liquidity removal excessive or unavailable");
  return reasons;
}
export function classify(
  pull: number,
  volumeRatio: number,
  reserveRatio: number,
): Health {
  for (const [state, r] of [
    ["DEAD", rules.health.dead],
    ["DISTRESSED", rules.health.distressed],
    ["THINNING", rules.health.thinning],
  ] as const) {
    if (
      pull >= r.pull ||
      volumeRatio <= r.volumeRatio ||
      reserveRatio <= r.reserveRatio
    )
      return state;
  }
  return "ACTIVE";
}
type Market = Pick<
  CoinGecko,
  "trades" | "tokenInfo" | "ohlcv" | "liquidityEvents"
> & {
  tokenPools(
    mint: string,
    maxPages?: number,
  ): Promise<Pool[] & { truncated?: boolean; pagesRead?: number }>;
};
type Decision = {
  address: string;
  name: string;
  reasons: string[];
  evidence: Evidence;
  snapshot?: Snapshot;
  traversal?: Awaited<ReturnType<PoolReader["ladder"]>>;
  conversion?: number;
  venue?: Venue;
  removedUsd?: number;
  addedUsd?: number;
  lastLpActivity?: number;
  volume1: number | null;
  tokenUsd: number | null;
  side: "base" | "quote";
};
// Time-weighted mean of minute closes over the window ending at `end`. Minutes without
// trades carry the previous close forward. Needs enough traded minutes inside the window.
export function twap(candles: number[][], end: number, minutes: number, minObserved: number) {
  const start = end - 60 * minutes;
  const sorted = candles.filter((c) => c[0] < end && c[4] > 0).sort((a, b) => a[0] - b[0]);
  const inside = sorted.filter((c) => c[0] >= start);
  if (inside.length < minObserved) return null;
  let i = 0,
    last: number | null = null,
    sum = 0,
    n = 0;
  for (let m = start; m < end; m += 60) {
    while (i < sorted.length && sorted[i][0] <= m) last = sorted[i++][4];
    if (last !== null) {
      sum += last;
      n++;
    }
  }
  return n >= minObserved ? sum / n : null;
}
async function mapLimit<T, R>(items: T[], fn: (x: T) => Promise<R>, limit = 3) {
  let index = 0;
  const results: R[] = [];
  await Promise.all(
    Array.from({ length: Math.min(items.length, limit) }, async () => {
      while (index < items.length) {
        const i = index++;
        results[i] = await fn(items[i]);
      }
    }),
  );
  return results;
}
export class DepthEngine {
  constructor(
    private market: Market,
    private chain: Pick<PoolReader, "read" | "lastLpActivity"> &
      Partial<Pick<PoolReader, "ladder">>,
    private now = () => Math.floor(Date.now() / 1000),
  ) {}
  async snapshot(mint: string) {
    const now = this.now();
    const [all, info] = await Promise.all([
      this.market.tokenPools(mint, rules.maxPoolPages),
      this.market.tokenInfo(mint),
    ]);
    const actual = all.filter((p) =>
      [p.relationships.base_token, p.relationships.quote_token].some(
        (t) => t.data.id === "solana_" + mint,
      ),
    );
    const flags = [
      ["mint", info.mint_authority],
      ["freeze", info.freeze_authority],
    ]
      .filter(([, v]) => v !== "no")
      .map(([k, v]) => k + " authority: " + (v ?? "missing"));
    const pools = await mapLimit(actual, async (p: Pool): Promise<Decision> => {
      const a = p.attributes;
      const side =
        p.relationships.base_token.data.id === "solana_" + mint
          ? "base"
          : "quote";
      const quoteUsd =
        side === "base" ? a.quote_token_price_usd : a.base_token_price_usd;
      const age = Date.parse(a.pool_created_at ?? "");
      const evidence: Evidence = {
        ageHours: Number.isFinite(age) ? (now - age / 1000) / 3600 : null,
        score: info.gt_score,
        reserveUsd: a.reserve_in_usd,
        volume24: a.volume_usd.h24,
      };
      const d: Decision = {
        address: a.address,
        name: a.name,
        side,
        evidence,
        reasons: reject(evidence),
        volume1: a.volume_usd.h1,
        tokenUsd: side === "base" ? a.base_token_price_usd : a.quote_token_price_usd,
      };
      const settlement = (
        side === "base"
          ? p.relationships.quote_token
          : p.relationships.base_token
      ).data.id;
      if (!rules.settlementMints.some((m) => settlement === "solana_" + m))
        d.reasons.push("Output mint has no supported USD exit");
      if (
        !/raydium|pumpswap|orca|whirlpool|meteora/i.test(
          p.relationships.dex.data.id,
        )
      )
        d.reasons.push("Unsupported DEX: " + p.relationships.dex.data.id);
      if (!d.reasons.length)
        try {
          const s = await this.chain.read(d.address, mint);
          const expectedQuote = (
            side === "base"
              ? p.relationships.quote_token
              : p.relationships.base_token
          ).data.id;
          const forward = s.mintA === mint;
          if (expectedQuote !== "solana_" + (forward ? s.mintB : s.mintA))
            throw new Error("Onchain quote mint mismatch");
          d.snapshot = s;
          if (!quoteUsd || quoteUsd <= 0)
            throw new Error("Missing quote-token USD conversion");
          d.conversion = quoteUsd;
          const [trades, events] = await Promise.all([
            this.market.trades(
              d.address,
              now - rules.anomalyWindowMinutes * 60,
              now,
            ),
            this.market
              .liquidityEvents(d.address, now - 86400, now)
              .catch(async (error: unknown) => {
                if (
                  !(error instanceof Error) ||
                  !error.message.startsWith("CoinGecko HTTP 400") ||
                  !s.lpMint
                )
                  throw error;
                // LP deposits mint shares and redemptions burn them. An older indexed
                // transaction proves the LP mint had no activity during this window.
                const last = await this.chain.lastLpActivity(s.lpMint);
                if (last === null || last >= now - 86400)
                  throw new Error(
                    "Liquidity events unavailable and LP activity unresolved",
                  );
                d.lastLpActivity = last;
                return [];
              }),
          ]);
          evidence.anomalyShare = trades.length
            ? trades.filter((t) => t.is_anomalous).length / trades.length
            : null;
          if (
            events.some(
              (v) =>
                v.volume_in_usd === null || !["add", "remove"].includes(v.kind),
            )
          )
            throw new Error("Incomplete liquidity event values");
          d.removedUsd = events
            .filter((v) => v.kind === "remove")
            .reduce((sum, v) => sum + v.volume_in_usd!, 0);
          d.addedUsd = events
            .filter((v) => v.kind === "add")
            .reduce((sum, v) => sum + v.volume_in_usd!, 0);
          evidence.removedShare =
            d.removedUsd / (a.reserve_in_usd! + d.removedUsd);
          d.reasons = reject(evidence);
          if (!d.reasons.length && s.kind === "constant-product")
            d.venue = {
              address: d.address,
              tokens: forward ? s.reserveA : s.reserveB,
              quoteUsd: (forward ? s.reserveB : s.reserveA) * quoteUsd,
              feeIn: s.feeIn,
              feeOut: s.feeOut,
            };
        } catch (e) {
          d.reasons.push(e instanceof Error ? e.message : "Pool read failed");
        }
      return d;
    });
    const concentrated = pools
      .filter((p) => p.snapshot && p.snapshot.kind !== "constant-product")
      .sort(
        (a, b) =>
          (b.evidence.reserveUsd ?? 0) - (a.evidence.reserveUsd ?? 0) ||
          a.address.localeCompare(b.address),
      );
    for (const [rank, p] of concentrated.entries()) {
      if (rank >= 2) {
        p.reasons.push(
          "Outside top two concentrated pools by reported reserve",
        );
        continue;
      }
      try {
        if (!this.chain.ladder) throw Error("Tick/bin reader unavailable");
        const ladder = await this.chain.ladder(p.snapshot!, mint);
        p.traversal = ladder;
        if (!p.reasons.length && p.conversion)
          p.venue = {
            address: p.address,
            tokens: 0,
            quoteUsd: 0,
            feeIn: 0,
            feeOut: 0,
            segments: ladder.segments.map((s) => ({
              ...s,
              price: s.price * p.conversion!,
            })),
          };
      } catch (e) {
        p.reasons.push(
          e instanceof Error ? e.message : "Tick/bin snapshot unavailable",
        );
      }
    }
    pools.sort((a, b) => a.address.localeCompare(b.address));
    const sources = pools
      .filter((p) => p.venue)
      .sort((a, b) => b.evidence.volume24! - a.evidence.volume24!);
    let reference: null | {
      address: string;
      usd: number;
      candles: number[][];
      method: "twap" | "pool price";
    } = null;
    const end = Math.floor(now / 60) * 60;
    for (const source of sources) {
      const candles = (
        await this.market.ohlcv(
          source.address,
          source.side,
          end - 1,
          rules.twapMinutes,
        )
      )
        .filter((c) => c[0] < end)
        .sort((a, b) => a[0] - b[0]);
      const usd = twap(candles, end, rules.twapMinutes, rules.minTwapCandles);
      if (usd !== null) {
        reference = { address: source.address, usd, candles, method: "twap" };
        break;
      }
    }
    // Quiet pools may not trade often enough for a TWAP. Size the curve from
    // CoinGecko's current pool price instead, and label the method in the report.
    if (!reference) {
      const priced = [...sources, ...pools.filter((p) => !p.venue)]
        .filter((p) => p.tokenUsd && p.tokenUsd > 0 && p.evidence.volume24)
        .sort((a, b) => b.evidence.volume24! - a.evidence.volume24!)[0];
      if (priced)
        reference = { address: priced.address, usd: priced.tokenUsd!, candles: [], method: "pool price" };
    }
    const observed = pools.filter(
      (p) =>
        p.removedUsd !== undefined &&
        p.addedUsd !== undefined &&
        p.volume1 !== null,
    );
    const total = (key: (p: Decision) => number) =>
      observed.reduce((sum, p) => sum + key(p), 0);
    const reserve = total((p) => p.evidence.reserveUsd!),
      removed = total((p) => p.removedUsd!),
      added = total((p) => p.addedUsd!);
    const h1 = total((p) => p.volume1!),
      priorHourly = (total((p) => p.evidence.volume24!) - h1) / 23;
    const openingEstimate = reserve + removed - added;
    const health =
      observed.length && priorHourly > 0 && openingEstimate > 0
        ? classify(
            removed / (reserve + removed),
            h1 / priorHourly,
            reserve / openingEstimate,
          )
        : null;
    const usdcPool = actual
      .filter((p) =>
        [p.relationships.base_token, p.relationships.quote_token].some(
          (t) => t.data.id === "solana_" + rules.settlementMints[1],
        ),
      )
      .sort(
        (a, b) =>
          (b.attributes.volume_usd.h24 ?? 0) -
          (a.attributes.volume_usd.h24 ?? 0),
      )[0];
    const usdcUsd = usdcPool
      ? usdcPool.relationships.base_token.data.id ===
        "solana_" + rules.settlementMints[1]
        ? usdcPool.attributes.base_token_price_usd
        : usdcPool.attributes.quote_token_price_usd
      : null;
    const scan = {
      pagesRead: all.pagesRead ?? null,
      maxPages: rules.maxPoolPages,
      truncated: all.truncated ?? false,
    };
    const inputs = { mint, asOf: now, rules, pools, info, reference, scan };
    return {
      mint,
      asOf: now,
      pools,
      scan,
      flags,
      info,
      reference,
      health,
      usdcUsd: usdcUsd && usdcUsd > 0 ? usdcUsd : null,
      healthCoverage: observed.length,
      inputsHash: inputsHash(inputs),
    };
  }
  async admitPools(mint: string) {
    return (await this.snapshot(mint)).pools;
  }
  async healthState(mint: string) {
    return (await this.snapshot(mint)).health;
  }
  async depthCurve(mint: string, sizes: readonly number[] = rules.nominalUsd) {
    return report(await this.snapshot(mint), undefined, sizes).curve;
  }
  async reserveSuggestion(mint: string, amount: number) {
    return report(await this.snapshot(mint), amount);
  }
}
export interface CrossCheck {
  atoms: string | null;
  usdcOut: number | null;
  usdOut: number | null;
  differencePct: number | null;
  flag: boolean | null;
  reason: string | null;
}
export interface BestRoute {
  usd: number | null;
  source: "jupiter" | "vetted pools" | null;
  // Share of the best route that the vetted pool model explains (0-100).
  vettedSharePct: number | null;
}
// The seller's real alternative to an auction is the best executable route right now.
// Jupiter aggregates every routable venue; the vetted-pool model explains how much of
// that route comes from pools that passed our risk checks.
export function bestRoute(modelUsd: number | null | undefined, jupiter: CrossCheck | null): BestRoute {
  const j = jupiter?.usdOut ?? null,
    m = modelUsd ?? null;
  if (j === null && m === null) return { usd: null, source: null, vettedSharePct: null };
  const usd = Math.max(j ?? -Infinity, m ?? -Infinity);
  return {
    usd,
    source: j !== null && j >= (m ?? -Infinity) ? "jupiter" : "vetted pools",
    vettedSharePct: j && m !== null ? Math.min(100, (100 * m) / j) : null,
  };
}
// Fill Jupiter checks into a report and derive the best route and reserve from them.
export function anchor<R extends ReturnType<typeof report>>(
  r: R,
  checks: { curve: (CrossCheck | null)[]; lot: CrossCheck | null },
): R {
  r.curve.forEach((row, i) => {
    row.jupiter = checks.curve[i] ?? null;
    row.best = bestRoute(row.quote?.usdOut, row.jupiter);
  });
  r.reserve.jupiter = checks.lot;
  r.reserve.best = bestRoute(r.reserve.dumpValueUsd, checks.lot);
  if (r.reserve.best.usd !== null)
    r.reserve.suggestedUsd = Math.max(rules.reserveFloorUsd, r.reserve.best.usd);
  return r;
}
// Hourly volatility (standard deviation of log returns, in %) from hourly closes.
export function hourlyVolatilityPct(candles: number[][], minCandles: number = rules.plan.minVolatilityCandles) {
  const closes = [...candles].sort((a, b) => a[0] - b[0]).map((c) => c[4]).filter((c) => c > 0);
  if (closes.length < minCandles) return null;
  const r = closes.slice(1).map((c, i) => Math.log(c / closes[i]));
  const mean = r.reduce((a, b) => a + b, 0) / r.length;
  return 100 * Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / (r.length - 1));
}
export interface PlanRow {
  chunks: number;
  hours: number;
  chunkUsd: number;
  proceedsUsd: number | null;
  source: BestRoute["source"];
  vsDumpPct: number | null;
  // One standard deviation of the average sale price versus today's price.
  priceRiskPct: number | null;
  // Each chunk as a share of an average hour's traded volume across the scanned pools.
  hourlyVolumeSharePct: number | null;
}
export interface SellPlan {
  lotUsd: number;
  hourlyVolatilityPct: number | null;
  hourlyVolumeUsd: number | null;
  rows: PlanRow[];
}
// Compare dumping the lot now with selling equal chunks over a period. Each chunk is
// priced at the best executable route for its size today, which assumes arbitrage
// refills the pools to the reference price between chunks. Spreading the sale swaps
// slippage for price risk: for an even sale over T hours the average price has a
// standard deviation of sigma_hour * sqrt(T / 3).
export function sellPlan(
  lotUsd: number,
  steps: { chunks: number; hours: number; best: BestRoute }[],
  volatilityPct: number | null,
  hourlyVolumeUsd: number | null,
): SellPlan {
  const dump = steps.find((s) => s.chunks === 1)?.best.usd ?? null;
  return {
    lotUsd,
    hourlyVolatilityPct: volatilityPct,
    hourlyVolumeUsd,
    rows: steps.map(({ chunks, hours, best }) => {
      const chunkUsd = lotUsd / chunks;
      const proceedsUsd = best.usd === null ? null : best.usd * chunks;
      return {
        chunks,
        hours,
        chunkUsd,
        proceedsUsd,
        source: best.source,
        vsDumpPct: proceedsUsd !== null && dump ? (100 * (proceedsUsd - dump)) / dump : null,
        priceRiskPct: volatilityPct === null ? null : volatilityPct * Math.sqrt(hours / 3),
        hourlyVolumeSharePct: hourlyVolumeUsd ? (100 * chunkUsd) / hourlyVolumeUsd : null,
      };
    }),
  };
}
export function report(
  s: Awaited<ReturnType<DepthEngine["snapshot"]>>,
  amount?: number,
  sizes: readonly number[] = rules.nominalUsd,
) {
  const venues = s.pools.flatMap((p) => (p.venue ? [p.venue] : []));
  const referenceUsd = s.reference?.usd ?? null;
  const snapshot = s.pools.find((p) => p.snapshot)?.snapshot;
  // Pool state is authoritative; token metadata covers mints with no admitted pool.
  const decimals = snapshot
    ? snapshot.mintA === s.mint
      ? snapshot.decimalsA
      : snapshot.decimalsB
    : (s.info.decimals ?? null);
  const toAtoms = (qty: number | null) =>
    qty !== null && qty > 0 && qty < 1e21 && decimals !== null
      ? qty
          .toFixed(decimals)
          .replace(".", "")
          .replace(/^0+(?=\d)/, "")
      : null;
  const curve = sizes.map((sizeUsd) => {
    const qty = referenceUsd ? sizeUsd / referenceUsd : null;
    const atoms = toAtoms(qty);
    const q =
      qty !== null
        ? split(
            venues,
            atoms && decimals !== null ? Number(atoms) / 10 ** decimals : qty,
          )
        : null;
    return {
      sizeUsd,
      atoms,
      jupiter: null as CrossCheck | null,
      best: null as BestRoute | null,
      quote: q ? { ...q, slippagePct: 100 * (1 - q.usdOut / sizeUsd) } : null,
    };
  });
  const qty = amount ?? (referenceUsd ? 100000 / referenceUsd : null);
  const quote = qty === null ? null : split(venues, qty);
  const excludedLiquidity = s.pools
    .filter((p) => !p.venue)
    .map((p) => ({
      address: p.address,
      name: p.name,
      reserveUsd: p.evidence.reserveUsd,
      reasons: p.reasons,
    }));
  return {
    mint: s.mint,
    asOf: s.asOf,
    attribution: "Data provided by CoinGecko",
    coverage:
      excludedLiquidity.length || venues.some((v) => v.segments)
        ? "partial depth"
        : "admitted pool depth",
    excludedLiquidity,
    health: s.health,
    healthCoverage: s.healthCoverage,
    flags: s.flags,
    holders: s.info.holders ?? null,
    referenceUsd,
    referencePool: s.reference?.address ?? null,
    referenceMethod: s.reference?.method ?? null,
    curve,
    plan: null as SellPlan | null,
    reserve: {
      tokenAmount: qty,
      atoms: toAtoms(qty),
      jupiter: null as CrossCheck | null,
      best: null as BestRoute | null,
      dumpValueUsd: quote?.usdOut ?? null,
      suggestedUsd: quote
        ? Math.max(rules.reserveFloorUsd, quote.usdOut)
        : null,
    },
    howWePricedThis: {
      poolsFound: s.pools.length,
      scan: s.scan,
      pools: s.pools,
      curve,
      inputsHash: s.inputsHash,
      configVersion: rules.version,
    },
  };
}
