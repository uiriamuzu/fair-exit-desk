import { useState } from "react";
type Row = {
  sizeUsd: number;
  quote: { usdOut: number } | null;
  jupiter: { usdOut: number | null; differencePct: number | null; flag: boolean | null } | null;
};
// Share of the nominal sale each route returns, per size bucket. One axis (0-100%).
const SERIES = [
  { key: "pool", label: "Admitted pools", color: "#257de0", dash: undefined },
  { key: "jup", label: "Jupiter route", color: "#f47230", dash: "5 4" },
] as const;
const W = 560, H = 230, L = 44, R = 96, T = 14, B = 34;
const money = (n: number) =>
  n >= 1e6 ? "$" + n / 1e6 + "M" : n >= 1e3 ? "$" + n / 1e3 + "k" : "$" + n;
export function DepthChart({ rows }: { rows: Row[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!rows.length) return null;
  const x = (i: number) => L + (rows.length === 1 ? 0 : (i * (W - L - R)) / (rows.length - 1));
  const y = (share: number) => T + (1 - Math.min(1, Math.max(0, share))) * (H - T - B);
  const value = (r: Row, k: "pool" | "jup") =>
    k === "pool" ? (r.quote ? r.quote.usdOut / r.sizeUsd : null) : r.jupiter?.usdOut != null ? r.jupiter.usdOut / r.sizeUsd : null;
  const path = (k: "pool" | "jup") =>
    rows
      .map((r, i) => [i, value(r, k)] as const)
      .filter(([, v]) => v != null)
      .map(([i, v], n) => (n ? "L" : "M") + x(i) + " " + y(v!))
      .join(" ");
  const last = rows.length - 1;
  const pct = (v: number | null) => (v == null ? "Missing" : (v * 100).toFixed(1) + "%");
  return (
    <figure className="depthchart">
      <figcaption>
        <b>Proceeds as a share of the nominal sale</b>
        <span className="legend">
          {SERIES.map((s) => (
            <span key={s.key}>
              <svg width="22" height="10" aria-hidden="true">
                <line x1="1" y1="5" x2="21" y2="5" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash} />
              </svg>
              {s.label}
            </span>
          ))}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Pool depth curve compared with Jupiter quotes. The table below lists the same values.">
        {[0, 0.25, 0.5, 0.75, 1].map((g) => (
          <g key={g}>
            <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke="#e3e6dc" strokeWidth="1" />
            <text x={L - 8} y={y(g) + 4} textAnchor="end" className="tick">{g * 100}%</text>
          </g>
        ))}
        {rows.map((r, i) => (
          <text key={r.sizeUsd} x={x(i)} y={H - 12} textAnchor="middle" className="tick">{money(r.sizeUsd)}</text>
        ))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="#9aa597" strokeWidth="1" />}
        {SERIES.map((s) => (
          <g key={s.key}>
            <path d={path(s.key)} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash} strokeLinejoin="round" />
            {rows.map((r, i) => {
              const v = value(r, s.key);
              return v == null ? null : (
                <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 5 : 4} fill={s.color} stroke="#fffef8" strokeWidth="2" />
              );
            })}
            {value(rows[last], s.key) != null && (
              <text x={x(last) + 10} y={y(value(rows[last], s.key)!) + (s.key === "pool" ? 14 : -6)} className="direct">
                {s.label.split(" ")[0]} {pct(value(rows[last], s.key))}
              </text>
            )}
          </g>
        ))}
        {rows.map((r, i) => (
          <rect key={i} x={x(i) - 30} y={T} width="60" height={H - T - B} fill="transparent"
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0}
            aria-label={money(r.sizeUsd) + " sale: pools " + pct(value(r, "pool")) + ", Jupiter " + pct(value(r, "jup"))} />
        ))}
      </svg>
      <p className="chart-tip" aria-live="polite">
        {hover == null
          ? "Hover or focus a size for both values. A gap above 5% means the admitted pools miss routes Jupiter can reach."
          : `${money(rows[hover].sizeUsd)} sale · pools ${pct(value(rows[hover], "pool"))} · Jupiter ${pct(value(rows[hover], "jup"))}` +
            (rows[hover].jupiter?.flag ? " · disagreement above 5%" : "")}
      </p>
    </figure>
  );
}
