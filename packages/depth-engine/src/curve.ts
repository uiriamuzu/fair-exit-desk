import { createHash } from "node:crypto";
export interface Venue {
  address: string;
  tokens: number;
  quoteUsd: number;
  feeIn: number;
  feeOut: number;
  segments?: { capacity: number; price: number; virtualInput?: number }[];
}
export function proceeds(v: Venue, qty: number) {
  const intoPool = qty * (1 - v.feeIn);
  return (v.quoteUsd * (1 - v.feeOut) * intoPool) / (v.tokens + intoPool);
}
export function split(venues: Venue[], amount: number) {
  if (!Number.isFinite(amount) || amount <= 0)
    throw new Error("Amount must be positive and finite");
  if (!venues.length) return null;
  if (venues.some((v) => v.segments)) return splitSegments(venues, amount);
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
// Within a tick the marginal price is p/(1+q/x)^2. In a DLMM bin it
// stays constant. Stop at the last decoded tick or bin.
function splitSegments(venues: Venue[], amount: number) {
  const curves = venues
    .map((v) => ({
      address: v.address,
      steps: v.segments ?? [
        {
          capacity: Infinity,
          price: (v.quoteUsd * (1 - v.feeOut) * (1 - v.feeIn)) / v.tokens,
          virtualInput: v.tokens / (1 - v.feeIn),
        },
      ],
    }))
    .sort((a, b) => a.address.localeCompare(b.address));
  const available = curves.reduce(
    (n, c) => n + c.steps.reduce((m, s) => m + s.capacity, 0),
    0,
  );
  if (available < amount) return null;
  const demand = (price: number) =>
    curves.map((c) => {
      let quantity = 0;
      for (const step of c.steps) {
        if (step.price <= price) break;
        const part =
          step.virtualInput === undefined
            ? step.capacity
            : Math.min(
                step.capacity,
                step.virtualInput * (Math.sqrt(step.price / price) - 1),
              );
        quantity += part;
        if (part < step.capacity) break;
      }
      return quantity;
    });
  let low = 0,
    high = Math.max(...curves.map((c) => c.steps[0].price));
  for (let i = 0; i < 90; i++) {
    const mid = (low + high) / 2;
    if (demand(mid).reduce((a, b) => a + b, 0) > amount) low = mid;
    else high = mid;
  }
  const quantities = demand(high);
  let left = amount - quantities.reduce((a, b) => a + b, 0);
  // At a constant-price bin the inverse marginal price is an interval.
  for (const [i, c] of curves.entries()) {
    let used = quantities[i];
    for (const step of c.steps) {
      if (used >= step.capacity) {
        used -= step.capacity;
        continue;
      }
      if (
        Math.abs(step.price - high) <= high * 1e-12 &&
        step.virtualInput === undefined
      ) {
        const fill = Math.min(left, step.capacity - used);
        quantities[i] += fill;
        left -= fill;
        used = 0;
        continue;
      }
      break;
    }
  }
  if (left > amount * 1e-10) return null;
  const poolsUsed = curves
    .map((c, i) => {
      let remaining = quantities[i],
        usdOut = 0;
      for (const s of c.steps) {
        const take = Math.min(s.capacity, remaining);
        usdOut +=
          (s.price * take) / (s.virtualInput ? 1 + take / s.virtualInput : 1);
        remaining -= take;
        if (remaining <= 0) break;
      }
      return { address: c.address, tokens: quantities[i], usdOut };
    })
    .filter((p) => p.tokens > 0);
  const usdOut = poolsUsed.reduce((n, p) => n + p.usdOut, 0);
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
