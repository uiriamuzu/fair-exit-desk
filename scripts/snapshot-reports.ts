// Price a watchlist of long-tail Solana tokens plus today's trending ones, and write
// static reports the hosted desk can serve without exposing the CoinGecko key.
// Usage: CG_API_KEY=... pnpm reports   (reads .env when present)
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { createApi } from "../apps/api/src/api";

// createApi loads the repository .env into process.env when present.
const api = createApi();
const key = process.env.CG_API_KEY;
if (!key) throw Error("Set CG_API_KEY (repository secret in CI, .env locally)");
const out = path.resolve("apps/web/public/reports");
const headers = { "x-cg-pro-api-key": key };
const cg = async (p: string) => {
  const r = await fetch("https://pro-api.coingecko.com/api/v3" + p, { headers });
  if (!r.ok) throw Error("CoinGecko HTTP " + r.status + " for " + p.split("?")[0]);
  return r.json();
};
// Long-tail Solana tokens by CoinGecko id, resolved to their Solana mints at run time.
const WATCHLIST = [
  "bonk", "dogwifcoin", "fartcoin", "book-of-meme", "moo-deng",
  "popcat", "cat-in-a-dogs-world", "peanut-the-squirrel", "gigachad-2",
];
const ANSEM = { mint: "9cRCn9rGT8V2imeM2BaKs13yhMEais3ruM3rPvTGpump", symbol: "ANSEM", name: "ANSEM" };
const STABLE_OR_MAJOR = new Set([
  "So11111111111111111111111111111111111111112",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
]);
type Target = { mint: string; symbol: string; name: string; source: "watchlist" | "trending" };

async function targets(): Promise<Target[]> {
  const list: Target[] = [];
  const markets = await cg("/coins/markets?vs_currency=usd&ids=" + WATCHLIST.join(","));
  for (const c of markets as { id: string; symbol: string; name: string }[]) {
    const coin = await cg("/coins/" + c.id + "?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false");
    if (coin.platforms?.solana) list.push({ mint: coin.platforms.solana, symbol: c.symbol.toUpperCase(), name: c.name, source: "watchlist" });
  }
  list.push({ ...ANSEM, source: "watchlist" });
  const trending = await cg("/onchain/networks/solana/trending_pools?include=base_token");
  const seen = new Set(list.map((t) => t.mint));
  for (const p of trending.data as { attributes: { name: string }; relationships: { base_token: { data: { id: string } } } }[]) {
    const mint = p.relationships.base_token.data.id.replace(/^solana_/, "");
    if (seen.has(mint) || STABLE_OR_MAJOR.has(mint)) continue;
    seen.add(mint);
    const symbol = p.attributes.name.split(" / ")[0];
    list.push({ mint, symbol, name: symbol, source: "trending" });
    if (list.filter((t) => t.source === "trending").length >= 5) break;
  }
  return list;
}

mkdirSync(out, { recursive: true });
const previous = existsSync(path.join(out, "index.json"))
  ? JSON.parse(readFileSync(path.join(out, "index.json"), "utf8"))
  : { tokens: [] };
const index: Record<string, unknown>[] = [];
try {
  for (const t of await targets()) {
    const started = Date.now();
    const res = await api.inject({ url: "/depth/" + t.mint });
    if (res.statusCode !== 200) {
      console.log("skip", t.symbol, res.statusCode, res.body.slice(0, 120));
      continue;
    }
    const r = res.json();
    // Keep the full audit trail for admitted pools and the largest exclusions; the
    // full pool list stays in the inputs hash.
    writeFileSync(path.join(out, t.mint + ".json"), JSON.stringify(r));
    const at = (size: number) => r.curve.find((c: { sizeUsd: number }) => c.sizeUsd === size);
    const lost = (size: number) => {
      const usd = at(size)?.best?.usd;
      return usd == null ? null : 100 * (1 - usd / size);
    };
    index.push({
      ...t,
      asOf: r.asOf,
      referenceUsd: r.referenceUsd,
      health: r.health,
      flags: r.flags,
      admitted: r.howWePricedThis.pools.filter((p: { reasons: string[] }) => !p.reasons.length).length,
      poolsScanned: r.howWePricedThis.poolsFound,
      lostPct: { "10000": lost(10000), "100000": lost(100000), "1000000": lost(1000000) },
      // Sizes no route could absorb at all: no executable exit, not missing data.
      noRoute: [10000, 100000, 1000000].filter(
        (size) => lost(size) === null && at(size)?.jupiter?.reason === "No route can fill this size",
      ),
      vettedSharePct100k: at(100000)?.best?.vettedSharePct ?? null,
      inputsHash: r.howWePricedThis.inputsHash,
    });
    console.log("priced", t.symbol.padEnd(10), ((Date.now() - started) / 1000).toFixed(0) + "s", "lost at $100k:", lost(100000)?.toFixed(1) ?? "n/a");
  }
} finally {
  await api.close();
}
if (!index.length) throw Error("No token could be priced; keeping the previous snapshot");
// Keep watchlist tokens that failed this run from the last good snapshot, marked stale.
for (const old of previous.tokens as { mint: string; source: string }[])
  if (old.source === "watchlist" && !index.some((t) => t.mint === old.mint)) index.push({ ...old, stale: true });
writeFileSync(
  path.join(out, "index.json"),
  JSON.stringify({ generatedAt: Math.floor(Date.now() / 1000), attribution: "Data provided by CoinGecko", tokens: index }, null, 2),
);
// Drop reports for tokens that left the list (old trending entries).
const keep = new Set(index.map((t) => t.mint + ".json").concat("index.json"));
for (const f of readdirSync(out)) if (!keep.has(f)) unlinkSync(path.join(out, f));
console.log("wrote", index.length, "reports to", out);
