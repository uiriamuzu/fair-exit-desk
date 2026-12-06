import { useState } from "react";
import {lotHref,certificateHref} from "../lib/links";
import Link from "next/link";
import { useRouter } from "next/router";
import { useAnchorWallet } from "@solana/wallet-adapter-react";
import { MarketPanel } from "../components/MarketPanel";
import { address, createLot, demoQuote, units } from "../lib/chain";
export default function Desk() {
  const router = useRouter(),
    wallet = useAnchorWallet();
  const [mint, setMint] = useState(""),
    [qty, setQty] = useState(""),
    [price, setPrice] = useState(""),
    [commit, setCommit] = useState("120"),
    [reveal, setReveal] = useState("120"),
    [lot, setLot] = useState(""),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false),
    [q, setQ] = useState<Awaited<ReturnType<typeof demoQuote>> | null>(null);
  async function inspect() {
    setQ(null);
    setErr("");
    setBusy(true);
    try {
      const quote = await demoQuote(address(mint), qty);
      setQ(quote);
      setPrice(units(quote.reserve, 6));
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function create() {
    if (!wallet) return;
    setBusy(true);
    setErr("");
    try {
      const result = await createLot(
        wallet,
        address(mint),
        qty,
        price,
        Number(commit),
        Number(reveal),
      );
      await router.push(lotHref(result.lot));
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="title">
        <small>Trading & financial markets</small>
        <h1>Block auction desk</h1>
        <p>
          Price a block against available liquidity, then open a sealed-bid
          auction on devnet.
        </p>
      </div>
      <div className="actions demo-links"><Link href="/live">Join the live demo auction</Link><Link href={certificateHref("AbVhUN4Yt9aUqCrsqQ8wGXSTG58RAtsW14JNNWAFDbCc")}>Browse a settled auction</Link></div>
      <div className="layout">
        <div>
          <section className="panel">
            <div className="panelhead">
              <div>
                <small>Seller · Solana devnet</small>
                <h2>Create a lot</h2>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void inspect();
              }}
            >
              <label>
                Devnet base mint
                <input
                  value={mint}
                  required
                  placeholder="Token mint with an active depth feed"
                  onChange={(e) => {
                    setMint(e.target.value);
                    setQ(null);
                  }}
                />
              </label>
              <label>
                Lot size
                <input
                  required
                  inputMode="decimal"
                  placeholder="Whole tokens"
                  value={qty}
                  onChange={(e) => {
                    setQty(e.target.value);
                    setQ(null);
                  }}
                />
              </label>
              <button disabled={busy}>Check pool proceeds</button>
            </form>
            {q && (
              <>
                <dl>
                  <dt>Dump value in test quote tokens</dt>
                  <dd>{units(q.dump, 6)}</dd>
                  <dt>Feed inputs hash</dt>
                  <dd>
                    <code>{q.hash}</code>
                  </dd>
                  <dt>Pool</dt>
                  <dd>
                    <code>{q.pool}</code>
                  </dd>
                </dl>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void create();
                  }}
                >
                  <label>
                    Reserve per whole token
                    <input
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                    />
                  </label>
                  <div className="pair">
                    <label>
                      Commit window (seconds)
                      <input
                        required
                        min="1"
                        type="number"
                        value={commit}
                        onChange={(e) => setCommit(e.target.value)}
                      />
                    </label>
                    <label>
                      Reveal window (seconds)
                      <input
                        required
                        min="1"
                        type="number"
                        value={reveal}
                        onChange={(e) => setReveal(e.target.value)}
                      />
                    </label>
                  </div>
                  <button disabled={!wallet || busy}>Create auction</button>
                  {!wallet && <p>Connect a seller wallet to escrow the lot.</p>}
                </form>
              </>
            )}
            {err && <p role="alert">{err}</p>}
          </section>
          <section className="panel">
            <h2>Open a lot</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                try {
                  void router.push(lotHref(address(lot).toBase58()));
                } catch {
                  setErr("Invalid lot address");
                }
              }}
            >
              <label>
                Lot address
                <input
                  required
                  value={lot}
                  onChange={(e) => setLot(e.target.value)}
                />
              </label>
              <button className="secondary">View auction</button>
            </form>
            <p>
              <Link href={lotHref("2TMtJZSpH5aSBifZcPeuPLMYDDk9NXHZdcEWcSzoBg4X")}>
                View the settled five-bidder auction →
              </Link>
            </p>
          </section>
        </div>
        <MarketPanel />
      </div>
    </>
  );
}
