import type { CrossCheck } from "@fair-exit/depth-engine";

export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export async function crossCheck(
  mint: string,
  atoms: string | null,
  modelUsd: number | null,
  usdcUsd: number | null,
  http = fetch,
): Promise<CrossCheck> {
  const result: CrossCheck = {
    atoms,
    usdcOut: null,
    usdOut: null,
    differencePct: null,
    flag: null,
    reason: null,
  };
  if (!atoms || BigInt(atoms) <= 0n || BigInt(atoms) > 18446744073709551615n)
    return { ...result, reason: "Missing or out-of-range token amount" };
  const url = new URL("https://api.jup.ag/swap/v1/quote");
  url.search = new URLSearchParams({
    inputMint: mint,
    outputMint: USDC,
    amount: atoms,
    slippageBps: "50",
  }).toString();
  try {
    const response = await http(url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      // Jupiter answers 400 NO_ROUTES_FOUND when no route can absorb the amount.
      throw Error(
        body?.errorCode === "NO_ROUTES_FOUND" || body?.errorCode === "COULD_NOT_FIND_ANY_ROUTE"
          ? "No route can fill this size"
          : "Jupiter HTTP " + response.status,
      );
    }
    const q = await response.json();
    if (
      q.inputMint !== mint ||
      q.outputMint !== USDC ||
      q.inAmount !== atoms ||
      !/^\d+$/.test(q.outAmount)
    )
      throw Error("Invalid Jupiter exact-input response");
    const usdcOut = Number(q.outAmount) / 1e6,
      usdOut = usdcUsd === null ? null : usdcOut * usdcUsd;
    const differencePct =
      usdOut && modelUsd !== null
        ? (100 * Math.abs(modelUsd - usdOut)) / usdOut
        : null;
    return {
      ...result,
      usdcOut,
      usdOut,
      differencePct,
      flag: differencePct === null ? null : differencePct > 5,
      reason: usdOut === null ? "Missing USDC/USD conversion" : null,
    };
  } catch (e) {
    return {
      ...result,
      reason: e instanceof Error ? e.message : "Jupiter unavailable",
    };
  }
}
