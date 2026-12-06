import { useState } from "react";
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
  async function load() {
    setBusy(true);
    setErr("");
    setP(null);
    try {
      const res = await fetch(
        "/pricing/depth/" +
          encodeURIComponent(mint.trim()) +
          (qty ? "?amount=" + encodeURIComponent(qty) : ""),
      );
      const d = await res.json();
      if (!res.ok) throw Error(d.message || d.error || "Pricing unavailable");
      setP(d);
      onLoad?.(d);
    } catch (e) {
      setErr(String(e));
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
        <span className="source">Data: CoinGecko</span>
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
      {err && <p role="alert">{err}</p>}
      {p && (
        <>
          <div className="metrics">
            <div>
              <small>Pool proceeds</small>
              <strong>{usd(p.reserve.dumpValueUsd)}</strong>
            </div>
            <div>
              <small>Reference per token</small>
              <strong>{usd(p.referenceUsd)}</strong>
            </div>
            <div>
              <small>Suggested reserve</small>
              <strong>{usd(p.reserve.suggestedUsd)}</strong>
            </div>
          </div>
          <details open>
            <summary>How we priced this</summary>
            <p>
              {p.howWePricedThis.poolsFound} pools found ·{" "}
              {p.reserve.tokenAmount?.toLocaleString() ?? "Missing"} tokens ·{" "}
              {new Date(p.asOf * 1000).toUTCString()}
            </p>
            <table>
              <thead>
                <tr>
                  <th>Sell size</th>
                  <th>Pool proceeds</th>
                  <th>Slippage</th>
                </tr>
              </thead>
              <tbody>
                {p.curve.map((row) => (
                  <tr key={row.sizeUsd}>
                    <td>{usd(row.sizeUsd)}</td>
                    <td>
                      {usd(row.quote?.usdOut)}
                      {row.quote && (
                        <meter
                          aria-label="Proceeds as fraction of nominal sale"
                          min={0}
                          max={1}
                          value={row.quote.usdOut / row.sizeUsd}
                        />
                      )}
                    </td>
                    <td>
                      {row.quote
                        ? row.quote.slippagePct.toFixed(2) + "%"
                        : "Missing"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {p.howWePricedThis.pools.map((v) => (
              <p key={v.address}>
                <b>{v.name}</b> ·{" "}
                {v.reasons.length ? v.reasons.join(" · ") : "Admitted"}
                <br />
                <code>{v.address}</code>
              </p>
            ))}
            <small>Inputs SHA-256</small>
            <code>{p.howWePricedThis.inputsHash}</code>
          </details>
          <details>
            <summary>Risk & liquidity</summary>
            <p>
              Health {p.health ?? "Missing"} · Holder concentration (top ten){" "}
              {p.holders?.distribution_percentage?.top_10 ?? "Missing"}% · Flags{" "}
              {p.flags.length ? p.flags.join(", ") : "None reported"}
            </p>
            {p.howWePricedThis.pools.map((v) => (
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
          </details>
        </>
      )}
    </section>
  );
}
