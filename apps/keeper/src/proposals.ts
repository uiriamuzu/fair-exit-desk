import { inputsHash, split, type DepthEngine } from "@fair-exit/depth-engine";
import type { Snapshot } from "@fair-exit/pool-reader";

const bpsTargets = [100, 200, 500] as const;
const maxU64 = (1n << 64n) - 1n;
type Input = Awaited<ReturnType<DepthEngine["snapshot"]>>;
type Pair = { pool: Snapshot; base: bigint; quote: bigint };

function propose(group: Pair[], s: Input) {
  const selected = group
    .sort((a, b) =>
      a.quote === b.quote
        ? a.pool.address.localeCompare(b.pool.address)
        : a.quote > b.quote
          ? -1
          : 1,
    )
    .slice(0, 4);
  const ranked = selected
    .map((p) => ({ ...p, spot: (p.quote << 64n) / p.base }))
    .sort((a, b) => (a.spot < b.spot ? -1 : a.spot > b.spot ? 1 : 0));
  const total = ranked.reduce((sum, p) => sum + p.quote, 0n);
  let cumulative = 0n;
  const mid = ranked.find((p) => {
    cumulative += p.quote;
    return cumulative * 2n >= total;
  })!;
  const venues = selected.map((p) => ({
    address: p.pool.address,
    tokens: Number(p.base),
    quoteUsd: Number(p.quote),
    feeIn: p.pool.feeIn,
    feeOut: p.pool.feeOut,
  }));
  // Use quote atoms on both sides. The engine only sees a consistent output unit.
  const depthTokens = bpsTargets.map((bps) => {
    let low = 0n,
      high = maxU64;
    while (low < high) {
      const q = (low + high + 1n) / 2n;
      const minOut =
        ((Number(q) * Number(mid.spot)) / 2 ** 64) * (1 - bps / 10000);
      if (split(venues, Number(q))!.usdOut >= minOut) low = q;
      else high = q - 1n;
    }
    return String(low);
  });
  const bandBps = s.health === "ACTIVE" ? 300 : 150;
  const mint = s.mint;
  const quoteMint = mid.pool.mintA === mint ? mid.pool.mintB : mid.pool.mintA;
  const inputs = {
    mint,
    quoteMint,
    configVersion: 1,
    engineHash: s.inputsHash,
    pools: selected.map((p) => p.pool),
    bandBps,
    bpsTargets,
  };
  return {
    mint,
    quoteMint,
    inputs,
    inputsHash: inputsHash(inputs),
    refSpotQ64: String(mid.spot),
    health: s.health,
    depthTokens,
    bandBps,
  };
}
export function mainnetProposals(s: Input) {
  const groups = new Map<string, Pair[]>();
  for (const p of s.pools) {
    if (!p.venue || !p.snapshot || p.snapshot.kind!=="constant-product") continue;
    const snap = p.snapshot;
    const forward = snap.mintA === s.mint;
    const quoteMint = forward ? snap.mintB : snap.mintA;
    const pair = {
      pool: snap,
      base: BigInt(forward ? snap.rawA : snap.rawB),
      quote: BigInt(forward ? snap.rawB : snap.rawA),
    };
    const group = groups.get(quoteMint) ?? [];
    group.push(pair);
    groups.set(quoteMint, group);
  }
  return [...groups.values()].map((group) => propose(group, s));
}
