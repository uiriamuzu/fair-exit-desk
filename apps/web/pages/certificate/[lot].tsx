import { Attribution } from "../../components/Attribution";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import {
  address,
  auction,
  certificate,
  digest,
  hex,
  units,
  accountLink,
  type LotData,
} from "../../lib/chain";
export default function Certificate() {
  const { query } = useRouter(),
    id = typeof query.lot === "string" ? query.lot : "";
  const [s, setS] = useState<LotData>(),
    [verify, setVerify] = useState(""),
    [err, setErr] = useState("");
  useEffect(() => {
    if (id)
      void Promise.resolve()
        .then(() => auction.account.lot.fetch(address(id)))
        .then(setS)
        .catch((e) => setErr(String(e)));
  }, [id]);
  if (!s)
    return (
      <div className="title">
        <h1>Settlement certificate</h1>
        <p>{err || "Reading devnet account…"}</p>
      </div>
    );
  const r = certificate(address(id), s),
    dump = BigInt(r.dumpValueHint),
    amount = BigInt(s.amount.toString()),
    filled = BigInt(r.filled),
    unit = 10n ** BigInt(s.decimals),
    gross = (BigInt(r.clearingPrice) * filled) / unit,
    complete = Object.keys(s.state)[0] === "settled",
    saved =
      amount === filled && dump > 0n
        ? Number(((gross - dump) * 10000n) / dump) / 100
        : null;
  async function check(file?: File) {
    try {
      const bytes = file
        ? new Uint8Array(await file.arrayBuffer())
        : new TextEncoder().encode(JSON.stringify(r));
      const result = hex(await digest(bytes));
      setVerify(
        result === hex(s!.reportHash)
          ? "Verified against the settled lot"
          : "Hash mismatch",
      );
    } catch (e) {
      setVerify(String(e));
    }
  }
  return (
    <>
      <div className="title">
        <small>
          Solana devnet · {complete ? "settled" : "pending settlement"}
        </small>
        <h1>Settlement certificate</h1>
      </div>
      <section className="panel">
        <div className="metrics">
          <div>
            <small>Clearing price</small>
            <strong>{units(r.clearingPrice, 6)}</strong>
          </div>
          <div>
            <small>Pool dump value</small>
            <strong>{units(dump, 6)}</strong>
          </div>
          <div>
            <small>Auction proceeds before atom rounding</small>
            <strong>{units(gross, 6)}</strong>
          </div>
          <div>
            <small>Saved vs pool</small>
            <strong>
              {saved === null ? "Missing" : saved.toFixed(2) + "%"}
            </strong>
          </div>
        </div>
        <p>
          {r.bidders} bidders · {units(filled, s.decimals)} tokens filled · All
          values in test quote tokens.
        </p>
        <p>
          CoinGecko reference for this devnet mint: missing.{" "}
          <Attribution />
        </p>
        <p>
          <a href={accountLink(id)}>Onchain lot & report hash ↗</a>
        </p>
        <code>{hex(s.reportHash)}</code>
        {complete && (
          <>
            <div className="actions">
              <button onClick={() => void check()}>Verify report</button>
              <a
                download={id + ".json"}
                href={
                  "data:application/json;charset=utf-8," +
                  encodeURIComponent(JSON.stringify(r))
                }
              >
                Download report JSON
              </a>
            </div>
            <label>
              Verify a downloaded report
              <input
                type="file"
                accept=".json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void check(f);
                }}
              />
            </label>
            <p role="status">{verify}</p>
          </>
        )}
      </section>
    </>
  );
}

export function getStaticPaths(){return {paths:[],fallback:process.env.NEXT_PUBLIC_DESK_BASE_PATH?false:'blocking'}}
export function getStaticProps(){return {props:{}}}
