import { Attribution } from "../../components/Attribution";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/router";
import {certificateHref} from "../../lib/links";
import Link from "next/link";
import { useAnchorWallet } from "@solana/wallet-adapter-react";
import { EventParser } from "@coral-xyz/anchor";
import { Buffer } from "buffer";
import { getMint } from "@solana/spl-token";
import {
  address,
  auction,
  guard,
  connection,
  market,
  accountLink,
  txLink,
  storageKey,
  units,
  hex,
  validBackup,
  commitBid,
  reveal,
  applyGuard,
  clearLot,
  claim,
  bidAddress,
  type Backup,
  type LotData,
} from "../../lib/chain";
function download(backup: Backup) {
  const href = URL.createObjectURL(
    new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = href;
  a.download = backup.lot + "-bid.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
export default function Lot() {
  const router = useRouter(),
    id = typeof router.query.lot === "string" ? router.query.lot : "",
    wallet = useAnchorWallet();
  const [s, setS] = useState<LotData>(),
    [risk, setRisk] = useState<string[][]>([]),
    [pauseSig, setPauseSig] = useState(""),
    [err, setErr] = useState(""),
    [sig, setSig] = useState(""),
    [working, setWorking] = useState(false),
    [clock, setClock] = useState(Math.floor(Date.now() / 1000));
  const [price, setPrice] = useState(""),
    [qty, setQty] = useState(""),
    [deposit, setDeposit] = useState(""),
    [saved, setSaved] = useState<Backup | null>(null),
    [bidState, setBidState] = useState("");
  const refresh = useCallback(async () => {
    if (!id) return;
    const key = address(id),
      data = await auction.account.lot.fetch(key);
    setS(data);
    if (wallet) {
      const b = await auction.account.bid.fetchNullable(
        bidAddress(key, wallet.publicKey),
      );
      setBidState(
        !b
          ? "No bid"
          : b.settled
            ? "Claimed"
            : b.revealed
              ? "Revealed"
              : "Committed",
      );
      const raw = localStorage.getItem(storageKey(key, wallet.publicKey));
      setSaved(
        raw ? validBackup(JSON.parse(raw), key, wallet.publicKey) : null,
      );
    } else {
      setSaved(null);
      setBidState("");
    }
  }, [id, wallet]);
  useEffect(() => {
    void refresh().catch((e) => setErr(String(e)));
    const t = setInterval(
      () => void refresh().catch((e) => setErr(String(e))),
      8000,
    );
    return () => clearInterval(t);
  }, [refresh]);
  useEffect(() => {
    const t = setInterval(() => setClock(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  const mint = s?.mint.toBase58(),
    phase = s ? Object.keys(s.state)[0] : "";
  useEffect(() => {
    if (!mint) return;
    let alive = true;
    void Promise.all([
      market(address(mint)),
      getMint(connection, address(mint)),
      connection.getSlot("confirmed"),
    ])
      .then(async ([m, token, slot]) => {
        const policy=await guard.account.config.fetch(m.config);
        const age=slot-m.state.updatedSlot.toNumber();
        if (alive)
          setRisk([
            ["Feed health", ["ACTIVE", "THINNING", "DISTRESSED", "DEAD"][m.state.health] ?? "Missing"],
            ["Guard band", m.state.bandBps / 100 + "% around the feed reference"],
            ["Feed age", age + " slots (" + (age > policy.maxStalenessSlots.toNumber() ? "stale: clearing will be refused until the keeper refreshes it" : "fresh") + ")"],
            ["Pools observed", String(m.state.poolCount)],
            ["Depth at 1% / 2% / 5% slippage", m.state.depthTokens.map((q) => units(BigInt(q.toString()), token.decimals)).join(" / ") + " tokens"],
            ["Updated slot", m.state.updatedSlot.toString()],
            ["Mint authority", token.mintAuthority?.toBase58() ?? "Revoked"],
            ["Freeze authority", token.freezeAuthority?.toBase58() ?? "Revoked"],
          ]);
      })
      .catch(() => {
        if (alive) setRisk([["Feed", "Missing: the depth feed for this mint could not be read"]]);
      });
    return () => {
      alive = false;
    };
  }, [mint, phase, s?.feedInputsHash.toString(), Math.floor(clock/30)]);
  useEffect(() => {
    if (phase !== "paused" || !id) return;
    let alive = true;
    void (async () => {
      const rows = await connection.getSignaturesForAddress(
        address(id),
        { limit: 15 },
        "confirmed",
      );
      const parser = new EventParser(auction.programId, auction.coder);
      for (const row of rows) {
        if (row.err) continue;
        const t = await connection.getTransaction(row.signature, {
          commitment: "confirmed",
          maxSupportedTransactionVersion: 0,
        });
        if (
          t?.meta?.logMessages &&
          [...parser.parseLogs(t.meta.logMessages)].some(
            (e) => e.name === "guardUpdated" && e.data.paused,
          )
        ) {
          if (alive) setPauseSig(row.signature);
          break;
        }
      }
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, [phase, id]);
  async function action(fn: () => Promise<string>) {
    setWorking(true);
    setErr("");
    try {
      setSig(await fn());
      await refresh();
    } catch (e) {
      setErr(String(e));
    } finally {
      setWorking(false);
    }
  }
  if (!s || !id)
    return (
      <section className="title">
        <h1>Auction lot</h1>
        <p role={err ? "alert" : "status"}>
          {err || "Reading devnet account…"}
        </p>
      </section>
    );
  const key = address(id),
    ce = s.commitEndTs.toNumber(),
    re = s.revealEndTs.toNumber(),
    live = phase === "open" || phase === "revealing",
    disabled = !wallet || working,
    closed = ["settled", "cleared", "cancelled"].includes(phase);
  return (
    <>
      <div className="title">
        <small>Solana devnet · {phase}</small>
        <h1>Auction lot</h1>
        <a href={accountLink(id)}>
          <code>{id}</code>
        </a>
      </div>
      {phase === "paused" && (
        <div className="banner">
          <strong>Auction paused by the price guard.</strong>{" "}
          {pauseSig ? (
            <a href={txLink(pauseSig)}>View guard transaction</a>
          ) : (
            "Checking transaction history…"
          )}
        </div>
      )}
      {err && <p role="alert">{err}</p>}
      {sig && (
        <p>
          <a href={txLink(sig)}>Confirmed transaction ↗</a>
        </p>
      )}
      <div className="layout">
        <section className="panel">
          <h2>Lot terms</h2>
          <div className="metrics">
            <div>
              <small>Base tokens</small>
              <strong>{units(s.amount.toString(), s.decimals)}</strong>
            </div>
            <div>
              <small>Reserve per token</small>
              <strong>{units(s.reservePrice.toString(), 6)}</strong>
            </div>
          </div>
          <dl>
            <dt>Mint</dt>
            <dd>
              <code>{mint}</code>
            </dd>
            <dt>Quote mint</dt>
            <dd>
              <code>{s.quoteMint.toBase58()}</code>
            </dd>
            <dt>Commit ends</dt>
            <dd>
              {new Date(ce * 1000).toUTCString()} · {Math.max(0, ce - clock)}s
            </dd>
            <dt>Reveal ends</dt>
            <dd>
              {new Date(re * 1000).toUTCString()} · {Math.max(0, re - clock)}s
            </dd>
            <dt>Unrevealed deposit penalty</dt>
            <dd>{s.forfeitBps / 100}%</dd>
            <dt>Bidders</dt>
            <dd>{s.bidCount} / 22</dd>
          </dl>
          <h2>Pool risk</h2>
          {risk.length ? (
            <dl className="risk">
              {risk.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
              <div>
                <dt>Pool dump value for the lot</dt>
                <dd>{units(s.dumpValueHint.toString(), 6)} test USDC</dd>
              </div>
            </dl>
          ) : (
            <p role="status">Reading the depth feed…</p>
          )}
          <p>
            Devnet liquidity history, LP removals, anomalous-trade share and
            holder concentration are unavailable for this test mint.
          </p>
          <small>Feed inputs SHA-256 at creation</small>
          <code>{hex(s.feedInputsHash)}</code>
          <p>
            <Attribution /> · No CoinGecko
            reference exists for this devnet test mint. Mainnet lots use
            CoinGecko pool, trade and liquidity data in the feed inputs.
          </p>
        </section>
        <section className="panel">
          <h2>Bidder desk</h2>
          {wallet ? (
            <p>Wallet bid · {bidState || "Checking…"}</p>
          ) : (
            <p>Connect a wallet to place or claim a bid.</p>
          )}
          {!closed && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (wallet)
                    void action(async () => {
                      const r = await commitBid(
                        wallet,
                        key,
                        s,
                        price,
                        qty,
                        deposit,
                      );
                      setSaved(r.backup);
                      return r.sig;
                    });
                }}
              >
                <label>
                  Bid price per token
                  <input
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    inputMode="decimal"
                  />
                </label>
                <div className="pair">
                  <label>
                    Bid quantity
                    <input
                      required
                      value={qty}
                      onChange={(e) => setQty(e.target.value)}
                      inputMode="decimal"
                    />
                  </label>
                  <label>
                    Quote deposit
                    <input
                      required
                      value={deposit}
                      onChange={(e) => setDeposit(e.target.value)}
                      inputMode="decimal"
                    />
                  </label>
                </div>
                <button
                  disabled={
                    disabled || !live || clock >= ce || bidState !== "No bid"
                  }
                >
                  Commit bid
                </button>
              </form>
              <p>The salt stays in this browser. Keep a backup for reveal.</p>
              {saved && (
                <button className="secondary" onClick={() => download(saved)}>
                  Download bid backup
                </button>
              )}
              <label>
                Restore bid backup
                <input
                  type="file"
                  accept=".json"
                  disabled={!wallet}
                  onChange={async (e) => {
                    try {
                      const file = e.target.files?.[0];
                      if (!file || !wallet) return;
                      const backup = validBackup(
                        JSON.parse(await file.text()),
                        key,
                        wallet.publicKey,
                      );
                      localStorage.setItem(
                        storageKey(key, wallet.publicKey),
                        JSON.stringify(backup),
                      );
                      setSaved(backup);
                    } catch (error) {
                      setErr(String(error));
                    }
                  }}
                />
              </label>
              <div className="actions">
                <button
                  disabled={
                    disabled ||
                    !live ||
                    clock < ce ||
                    clock >= re ||
                    !saved ||
                    bidState !== "Committed"
                  }
                  onClick={() =>
                    wallet &&
                    saved &&
                    void action(() => reveal(wallet, key, saved))
                  }
                >
                  Reveal bid
                </button>
                <button
                  className="secondary"
                  disabled={disabled}
                  onClick={() =>
                    wallet && void action(() => applyGuard(wallet, key, s))
                  }
                >
                  Check guard
                </button>
                <button
                  disabled={disabled || !live || clock < re}
                  onClick={() =>
                    wallet && void action(() => clearLot(wallet, key, s))
                  }
                >
                  Clear auction
                </button>
              </div>
            </>
          )}
          {closed && (
            <>
              <p>
                Clearing price {units(s.clearingPrice.toString(), 6)} · Filled{" "}
                {units(s.filledAmount.toString(), s.decimals)}
              </p>
              <div className="actions">
                <button
                  disabled={
                    disabled || !["Committed", "Revealed"].includes(bidState)
                  }
                  onClick={() =>
                    wallet && void action(() => claim(wallet, key, s))
                  }
                >
                  Claim bid
                </button>
                {wallet?.publicKey.equals(s.seller) && phase !== "settled" && (
                  <button
                    disabled={disabled}
                    onClick={() =>
                      wallet && void action(() => claim(wallet, key, s, true))
                    }
                  >
                    Settle seller
                  </button>
                )}
              </div>
              <p>
                <Link href={certificateHref(id)}>
                  View results & certificate →
                </Link>
              </p>
            </>
          )}
        </section>
      </div>
    </>
  );
}

export function getStaticPaths(){return {paths:[],fallback:process.env.NEXT_PUBLIC_DESK_BASE_PATH?false:'blocking'}}
export function getStaticProps(){return {props:{}}}
