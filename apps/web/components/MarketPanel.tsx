import { Attribution } from "./Attribution";
import {basePath} from "../lib/links";
import { useEffect, useState } from "react";
import { DepthChart } from "./DepthChart";
import type { report } from "@fair-exit/depth-engine";
export type Pricing = ReturnType<typeof report>;
export const ANSEM = "9cRCn9rGT8V2imeM2BaKs13yhMEais3ruM3rPvTGpump";
const usd = (n: number | null | undefined) =>
  n == null
    ? "Missing"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: n < 1 ? 9 : 2,
      }).format(n);
// Collapse per-pool error details so the summary counts group like reasons together.
export const reasonGroup = (r: string) =>
  r.replace(/^CoinGecko HTTP (\d+) for .*liquidity_events$/, "Liquidity history unavailable (CoinGecko HTTP $1)");
type Snapshot = {
  generatedAt: number;
  tokens: {
    mint: string;
    symbol: string;
    name: string;
    source: "watchlist" | "trending";
    admitted: number;
    poolsScanned: number;
    lostPct: Record<string, number | null>;
    noRoute?: number[];
    stale?: boolean;
  }[];
};
const pct = (n: number | null | undefined) => (n == null ? "Not enough data" : n.toFixed(1) + "%");
export function MarketPanel({
  defaultMint = ANSEM,
  onLoad,
}: {
  defaultMint?: string;
  onLoad?: (p: Pricing) => void;
}) {
  const [mint, setMint] = useState(defaultMint),
    [qty, setQty] = useState(""),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(""),
    [p, setP] = useState<Pricing | null>(null);
  const [example, setExample] = useState(""),
    [shown, setShown] = useState(10),
    [snap, setSnap] = useState<Snapshot | null>(null);
  const pools = p?.howWePricedThis.pools ?? [];
  const admitted = pools.filter((v) => !v.reasons.length);
  const excluded = pools
    .filter((v) => v.reasons.length)
    .sort((a, b) => (b.evidence.reserveUsd ?? 0) - (a.evidence.reserveUsd ?? 0));
  const reasonCounts = Object.entries(
    excluded
      .flatMap((v) => v.reasons.map(reasonGroup))
      .reduce<Record<string, number>>((m, r) => ((m[r] = (m[r] ?? 0) + 1), m), {}),
  ).sort((a, b) => b[1] - a[1]);
  // Precomputed reports: the hosted desk has no API key, so a scheduled job prices
  // a token list server-side and publishes the results as static files.
  useEffect(() => {
    fetch(basePath + "/reports/index.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Snapshot | null) => {
        if (!d) return;
        setSnap(d);
        // A link such as /?mint=<address> (used by the Seeker app) opens that token.
        const wanted = new URLSearchParams(window.location.search).get("mint") ?? defaultMint;
        const first = d.tokens.find((t) => t.mint === wanted) ?? d.tokens.find((t) => t.mint === defaultMint);
        if (basePath && first) void load(first.mint, first.symbol);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function load(saved?: string, symbol?: string) {
    setBusy(true);
    setExample("");
    setShown(10);
    setErr("");
    setP(null);
    try {
      const want = saved ?? mint.trim();
      const listed = snap?.tokens.find((t) => t.mint === want);
      if (basePath && !saved) {
        if (qty) throw Error("Custom sell amounts need live pricing, which runs on the local API (see README). Clear the amount to open the latest report.");
        if (!listed) throw Error("This mint is not in the latest snapshot. Live pricing of any mint runs on the local API (see README); pick a token from the list below.");
      }
      const fromSnapshot = !!saved || (basePath && listed);
      const res = await fetch(
        fromSnapshot
          ? basePath + "/reports/" + want + ".json"
          : "/pricing/depth/" + encodeURIComponent(want) + (qty ? "?amount=" + encodeURIComponent(qty) : ""),
      );
      if (!res.ok) throw Error("Pricing service unavailable (HTTP " + res.status + "). Open a token from the latest snapshot below.");
      const d = await res.json();
      setP(d);
      if (fromSnapshot) {
        setExample(symbol ?? listed?.symbol ?? "Saved");
        setMint(d.mint);
        setQty("");
      }
      onLoad?.(d);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  // Worst exits first; a size no route can fill ranks above any measured loss.
  const rank = (t: Snapshot["tokens"][number]) =>
    t.noRoute?.includes(100000) ? 101 : (t.lostPct["100000"] ?? -1);
  const ranked = [...(snap?.tokens ?? [])].sort(
    (a, b) => rank(b) - rank(a),
  );
  return (
    <section className="panel">
      <div className="panelhead">
        <div>
          <small>Mainnet · USD</small>
          <h2>Depth & reserve</h2>
        </div>
        <Attribution />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
      >
        <label>
          Pricing mint
          <input
            required
            value={mint}
            onChange={(e) => setMint(e.target.value)}
          />
        </label>
        <label>
          Sell amount in whole tokens
          <input
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="Default $100,000 equivalent"
          />
        </label>
        <button disabled={busy}>
          {busy ? "Reading pools…" : "Price the block"}
        </button>
      </form>
      {snap && (
        <div className="snapshot">
          <h3>Latest snapshot: what a $100k sale loses right now</h3>
          <p className="skeleton">
            Priced {new Date(snap.generatedAt * 1000).toUTCString()} from CoinGecko onchain data and Jupiter quotes.
            Refreshed on a schedule; open any token for its full audit trail.
          </p>
          <table>
            <thead>
              <tr>
                <th>Token</th>
                <th>Lost at $100k</th>
                <th>Lost at $1M</th>
                <th>Pools admitted</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((t) => (
                <tr key={t.mint}>
                  <td>
                    <button type="button" className="linkish" disabled={busy} onClick={() => load(t.mint, t.symbol)}>
                      {t.symbol}
                    </button>
                    {t.source === "trending" && <small>Trending</small>}
                    {t.stale && <small>From an earlier run</small>}
                  </td>
                  <td>{t.noRoute?.includes(100000) ? "No route can fill it" : pct(t.lostPct["100000"])}</td>
                  <td>{t.noRoute?.includes(1000000) ? "No route can fill it" : pct(t.lostPct["1000000"])}</td>
                  <td>
                    {t.admitted} of {t.poolsScanned}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Attribution />
        </div>
      )}
      {example && p && (
        <p role="status">
          {example} report · priced {new Date(p.asOf * 1000).toUTCString()}
        </p>
      )}
      {err && <p role="alert">{err}</p>}
      {busy && (
        <p role="status" className="skeleton">
          Reading pools, vaults, ticks and Jupiter quotes. A cold lookup
          takes about half a minute.
        </p>
      )}
      {!p && !busy && !err && (
        <p className="skeleton">
          No report yet. Price a mint, or open one from the latest snapshot.
        </p>
      )}
      {p && (
        <>
          <div className="metrics">
            <div>
              <small>If you sold it all now</small>
              <strong>{usd(p.reserve.best?.usd ?? p.reserve.dumpValueUsd)}</strong>
              <small>
                {p.reserve.best?.source === "jupiter"
                  ? "Best route via Jupiter"
                  : "Vetted pools"}
                {p.reserve.tokenAmount != null &&
                  p.referenceUsd != null &&
                  p.reserve.best?.usd != null &&
                  " · " +
                    (100 - (100 * p.reserve.best.usd) / (p.reserve.tokenAmount * p.referenceUsd)).toFixed(1) +
                    "% below market value"}
              </small>
            </div>
            <div>
              <small>Reference per token</small>
              <strong>{usd(p.referenceUsd)}</strong>
              <small>{p.referenceMethod === "pool price" ? "Latest price of the busiest pool (too few trades for a 30-minute average)" : "30-minute average price from the busiest admitted pool"}</small>
            </div>
            <div>
              <small>Auction reserve (beat the best route)</small>
              <strong>{usd(p.reserve.suggestedUsd)}</strong>
            </div>
          </div>
          {p.plan && (
            <div className="plan">
              <h3>Sell plan: dump now, spread it out, or auction?</h3>
              <table>
                <thead>
                  <tr>
                    <th>Plan</th>
                    <th>Expected proceeds</th>
                    <th>vs dumping now</th>
                    <th>Price risk (±1σ)</th>
                    <th>Each sale vs an hour's DEX volume</th>
                  </tr>
                </thead>
                <tbody>
                  {p.plan.rows.map((row) => (
                    <tr key={row.chunks}>
                      <td>
                        {row.chunks === 1
                          ? "Dump it all now"
                          : `${row.chunks} sales of ${usd(row.chunkUsd)} over ${row.hours}h`}
                      </td>
                      <td>{usd(row.proceedsUsd)}</td>
                      <td>
                        {row.chunks === 1 || row.vsDumpPct == null
                          ? "–"
                          : (row.vsDumpPct >= 0 ? "+" : "") + row.vsDumpPct.toFixed(1) + "%"}
                      </td>
                      <td>{row.priceRiskPct == null ? "Missing" : "±" + row.priceRiskPct.toFixed(1) + "%"}</td>
                      <td>{row.hourlyVolumeSharePct == null ? "Missing" : row.hourlyVolumeSharePct.toFixed(0) + "%"}</td>
                    </tr>
                  ))}
                  <tr>
                    <td>Sealed-bid auction</td>
                    <td>At least {usd(p.reserve.suggestedUsd)}, or no sale</td>
                    <td>Never below dumping</td>
                    <td>Bids are fixed prices; the guard pauses if the pool leaves its band</td>
                    <td>None: one block trade, no pool impact</td>
                  </tr>
                </tbody>
              </table>
              <p className="note">
                Each sale is priced at today&apos;s best route for its size, assuming arbitrage refills the pools
                between sales. That is optimistic when one sale is a large share of an hour&apos;s onchain DEX
                volume ({usd(p.plan.hourlyVolumeUsd)} across the scanned pools). Spreading the sale leaves unsold
                tokens exposed to the market: ±1σ is the spread of the average sale price, from{" "}
                {p.plan.hourlyVolatilityPct == null
                  ? "hourly candles (not enough history for this token)"
                  : `${p.plan.hourlyVolatilityPct.toFixed(2)}% hourly volatility in CoinGecko hourly candles`}
                . The auction sells the whole block at once to bidders who beat the dump price.
              </p>
            </div>
          )}
          <details open>
            <summary>How we priced this</summary>
            <p>
              {p.coverage} · {p.howWePricedThis.pools.filter(x=>!x.reasons.length).length} admitted of {p.howWePricedThis.poolsFound} pools found ·{" "}
              {p.reserve.tokenAmount?.toLocaleString() ?? "Missing"} tokens ·{" "}
              {new Date(p.asOf * 1000).toUTCString()}
            </p>
            <p className="note">
              <b>Two numbers, one truth.</b> Jupiter quotes the exact token
              amount across every route it can reach, which is what a seller
              would really get by dumping. Our vetted-pool model prices only
              pools that passed the risk checks below, read from onchain
              ticks, bins and vaults.{" "}
              {p.reserve.best?.vettedSharePct != null &&
                `Vetted pools explain ${p.reserve.best.vettedSharePct.toFixed(0)}% of the best route for this lot.`}{" "}
              The rest comes from venues we exclude or cannot model (
              {p.coverage}).
              {p.howWePricedThis.scan?.truncated &&
                ` Scanned the top ${p.howWePricedThis.pools.length} pools by CoinGecko's 24h volume and liquidity ranking.`}
            </p>
            <DepthChart rows={p.curve} />
            <table>
              <thead>
                <tr>
                  <th>Sell size</th>
                  <th>Best route</th>
                  <th>Vetted pools</th>
                  <th>Vetted share</th>
                  <th>Lost to slippage</th>
                </tr>
              </thead>
              <tbody>
                {p.curve.map((row) => (
                  <tr key={row.sizeUsd}>
                    <td>{usd(row.sizeUsd)}</td>
                    <td>
                      {usd(row.best?.usd ?? row.jupiter?.usdOut)}
                      {row.best?.usd != null && (
                        <meter
                          aria-label="Proceeds as fraction of nominal sale"
                          min={0}
                          max={1}
                          value={row.best.usd / row.sizeUsd}
                        />
                      )}
                      {row.jupiter?.reason && <small>Jupiter: {row.jupiter.reason}</small>}
                    </td>
                    <td>{usd(row.quote?.usdOut)}</td>
                    <td>
                      {row.best?.vettedSharePct == null
                        ? "Missing"
                        : row.best.vettedSharePct.toFixed(0) + "%"}
                    </td>
                    <td>
                      {row.best?.usd != null
                        ? (100 * (1 - row.best.usd / row.sizeUsd)).toFixed(1) + "%"
                        : "Missing"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <small>
              <Attribution /> · Onchain state: Solana mainnet · Route quotes:
              Jupiter
            </small>
            <h3>Admitted pools ({admitted.length})</h3>
            {admitted.length ? (
              admitted.map((v) => (
                <p key={v.address}>
                  <b>{v.name}</b> · Reserves {usd(v.evidence.reserveUsd)}
                  <br />
                  <code>{v.address}</code>
                </p>
              ))
            ) : (
              <p>No pool passed admission. The curve is empty.</p>
            )}
            <h3>Rejected pools ({excluded.length})</h3>
            <ul className="reasons">
              {reasonCounts.map(([reason, n]) => (
                <li key={reason}>
                  <span>{reason}</span> <b>{n.toLocaleString()}</b>
                </li>
              ))}
            </ul>
            <p>Excluded liquidity, largest reported reserves first:</p>
            {excluded.slice(0, shown).map((v) => (
              <p key={v.address}>
                <b>{v.name}</b> · Reserves {usd(v.evidence.reserveUsd)} ·{" "}
                {v.reasons.map(reasonGroup).join(" · ")}
                <br />
                <code>{v.address}</code>
              </p>
            ))}
            {shown < excluded.length && (
              <button type="button" onClick={() => setShown(shown + 50)}>
                Show more excluded pools ({(excluded.length - shown).toLocaleString()} left)
              </button>
            )}
            <small className="hashlabel">Inputs SHA-256</small>
            <code>{p.howWePricedThis.inputsHash}</code>
          </details>
          <details>
            <summary>Risk & liquidity</summary>
            <p>
              Health {p.health ?? "Missing"} · Holder concentration (top ten){" "}
              {p.holders?.distribution_percentage?.top_10 == null?'Missing':p.holders.distribution_percentage.top_10+'%'} · Flags{" "}
              {p.flags.length ? p.flags.join(", ") : "None reported"}
            </p>
            {admitted.map((v) => (
              <p key={v.address}>
                <b>{v.name}</b> · Reserves {usd(v.evidence.reserveUsd)} · 24h
                additions {usd(v.addedUsd)} · 24h removals {usd(v.removedUsd)} ·
                Anomalous trades{" "}
                {v.evidence.anomalyShare == null
                  ? "Missing"
                  : (v.evidence.anomalyShare * 100).toFixed(2) + "%"}
              </p>
            ))}
            <p>Historical reserve snapshots are unavailable.</p>
            <Attribution />
          </details>
        </>
      )}
    </section>
  );
}
