import { Attribution } from "./Attribution";
import {basePath} from "../lib/links";
import { useState } from "react";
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
    [shown, setShown] = useState(10);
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
  async function load(sample?:'ansem'|'bonk') {
    setBusy(true);setExample('');setShown(10);
    setErr("");
    setP(null);
    try {
      if(basePath&&!sample)throw Error("Live pricing runs on the local API. Select a recorded mainnet example below.");
      const res = await fetch(
        sample ? basePath+"/examples/"+sample+".json" : "/pricing/depth/" +
          encodeURIComponent(mint.trim()) +
          (qty ? "?amount=" + encodeURIComponent(qty) : ""),
      );
      if(!res.ok)throw Error('Pricing service unavailable (HTTP '+res.status+'). You can open a recorded example below.');
      const d = await res.json();
      if (!res.ok) throw Error(d.message || d.error || "Pricing unavailable");
      setP(d);
      if(sample){setExample(sample.toUpperCase());setMint(d.mint);setQty('')}
      onLoad?.(d);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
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
      <div className="actions"><button type="button" disabled={busy} onClick={()=>load('ansem')}>Recorded ANSEM</button><button type="button" disabled={busy} onClick={()=>load('bonk')}>Recorded BONK</button></div>
      {example&&<p role="status">Recorded {example} snapshot · {new Date(p!.asOf*1000).toUTCString()}</p>}
      {err && <p role="alert">{err}</p>}
      {busy && (
        <p role="status" className="skeleton">
          Reading pools, vaults, ticks and Jupiter quotes. A cold lookup pages
          through every pool and can take several minutes.
        </p>
      )}
      {!p && !busy && !err && (
        <p className="skeleton">
          No report yet. Price a mint, or open a recorded mainnet example.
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
            </div>
            <div>
              <small>Auction reserve (beat the best route)</small>
              <strong>{usd(p.reserve.suggestedUsd)}</strong>
            </div>
          </div>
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
