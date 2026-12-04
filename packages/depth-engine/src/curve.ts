import { createHash } from "node:crypto";
export interface Venue {
  address: string;
  tokens: number;
  quoteUsd: number;
  feeIn: number;
  feeOut: number;
}
export function proceeds(v: Venue, qty: number) {
  const intoPool = qty * (1 - v.feeIn);
  return (v.quoteUsd * (1 - v.feeOut) * intoPool) / (v.tokens + intoPool);
}
export function split(venues: Venue[], amount: number) {
  if (!Number.isFinite(amount) || amount <= 0)
    throw new Error("Amount must be positive and finite");
  if (!venues.length) return null;
  // Express each curve as y*q/(x+q). At the optimum all used venues have
  // equal marginal proceeds y*x/(x+q)^2. Add venues in marginal-price order.
  const curves = venues
    .map((v) => ({
      v,
      x: v.tokens / (1 - v.feeIn),
      y: v.quoteUsd * (1 - v.feeOut),
    }))
    .sort(
      (a, b) => b.y / b.x - a.y / a.x || a.v.address.localeCompare(b.v.address),
    );
  let roots = 0,
    capacity = 0,
    scale = 0;
  for (const { x, y } of curves) {
    if (roots && Math.sqrt(x / y) >= scale) break;
    roots += Math.sqrt(x * y);
    capacity += x;
    scale = (amount + capacity) / roots;
  }
  const poolsUsed = curves
    .map(({ v, x, y }) => {
      const tokens = Math.max(0, scale * Math.sqrt(x * y) - x);
      return { address: v.address, tokens, usdOut: proceeds(v, tokens) };
    })
    .filter((p) => p.tokens > 0);
  const usdOut = poolsUsed.reduce((sum, p) => sum + p.usdOut, 0);
  return { tokens: amount, usdOut, effectivePrice: usdOut / amount, poolsUsed };
}
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, canonical(v)]),
    );
  return value;
}
export function inputsHash(inputs: unknown) {
  return createHash("sha256")
    .update(JSON.stringify(canonical(inputs)))
    .digest("hex");
}
