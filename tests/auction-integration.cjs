const assert = require("node:assert/strict");
const { createHash, randomBytes } = require("node:crypto");
const { createRequire } = require("node:module");
const deps = createRequire(require.resolve("../apps/keeper/package.json"));
const {
  Keypair,
  PublicKey,
  SystemProgram,
  ComputeBudgetProgram,
  Transaction,
  TransactionInstruction,
} = deps("@solana/web3.js");
const {
  TOKEN_PROGRAM_ID,
  getOrCreateAssociatedTokenAccount,
  getAccount,
  mintTo,
} = deps("@solana/spl-token");
const anchor = deps("@coral-xyz/anchor");
const bn = (n) => new anchor.BN(String(n));
const atoms = 1000000n;
const u64 = (n) => {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64LE(BigInt(n));
  return bytes;
};
const hash = (...parts) => {
  const h = createHash("sha256");
  for (const p of parts) h.update(p);
  return h.digest();
};
const readonly = (pubkey) => ({ pubkey, isSigner: false, isWritable: false });
const delay = (ms) => new Promise((done) => setTimeout(done, ms));
async function runAuction({
  conn,
  provider,
  payer,
  program,
  guard,
  demo,
  a,
  b,
  pool,
  config,
  feed,
  baseVault,
  quoteVault,
  publish,
  initial,
  devnet,
}) {
  const auction = program("fair_exit");
  const pd = (...seeds) =>
    PublicKey.findProgramAddressSync(
      seeds.map((s) =>
        typeof s === "string"
          ? Buffer.from(s)
          : Buffer.isBuffer(s)
            ? s
            : s.toBuffer(),
      ),
      auction.programId,
    )[0];
  const programIds = {
    tokenProgram: TOKEN_PROGRAM_ID,
    systemProgram: SystemProgram.programId,
  };
  const guardAccounts = { config, feed, depthProgram: guard.programId };
  const sigs = {};
  const budget = ComputeBudgetProgram.setComputeUnitLimit({ units: 900000 });
  const baseState = await demo.account.demoPool.fetch(pool);
  const dumpValue =
    (BigInt(baseState.quote.toString()) * 10n * atoms) /
    (BigInt(baseState.base.toString()) + 10n * atoms);
  const now = async () => {
    const slot = await conn.getSlot("confirmed");
    const value = await conn.getBlockTime(slot);
    if (value == null) throw Error("Missing chain time");
    return value;
  };
  const until = async (end) => {
    while ((await now()) < end) await delay(devnet ? 1500 : 400);
  };
  const plans = [
    [1500000n, 4n],
    [1300000n, 4n],
    [1100000n, 4n],
    [700000n, 5n],
    [2000000n, 2n],
  ];
  const bidders = [];
  for (const [price, whole] of plans) {
    const wallet = Keypair.generate(),
      owner = wallet.publicKey;
    const qty = whole * atoms,
      salt = randomBytes(32);
    const deposit = bidders.length === 4 ? atoms : price * whole;
    const baseDst = (
      await getOrCreateAssociatedTokenAccount(
        conn,
        payer,
        a.mint,
        owner,
        false,
        "confirmed",
      )
    ).address;
    const quoteDst = (
      await getOrCreateAssociatedTokenAccount(
        conn,
        payer,
        b.mint,
        owner,
        false,
        "confirmed",
      )
    ).address;
    await mintTo(
      conn,
      payer,
      b.mint,
      quoteDst,
      payer,
      deposit + 2n * atoms,
      [],
      { commitment: "confirmed" },
    );
    bidders.push({
      wallet,
      owner,
      qty,
      price,
      salt,
      deposit,
      baseDst,
      quoteDst,
    });
  }
  await provider.sendAndConfirm(
    new Transaction().add(
      ...bidders.map((v) =>
        SystemProgram.transfer({
          fromPubkey: payer.publicKey,
          toPubkey: v.owner,
          lamports: 8000000,
        }),
      ),
    ),
  );
  const start = await now(),
    commitEnd = start + (devnet ? 65 : 24),
    revealEnd = commitEnd + (devnet ? 75 : 24);
  const buildLot = async (reserve) => {
    const nonce = randomBytes(8).readBigUInt64LE(),
      lot = pd("lot", payer.publicKey, u64(nonce)),
      escrow = pd("escrow", lot),
      quoteVault = pd("cash", lot);
    const newLot = { lot, escrow, quoteVault };
    await publish();
    newLot.create = await auction.methods
      .createLot({
        nonce: bn(nonce),
        amount: bn(10n * atoms),
        reservePrice: bn(reserve),
        dumpValueHint: bn(dumpValue),
        commitEndTs: bn(commitEnd),
        revealEndTs: bn(revealEnd),
        forfeitBps: 500,
      })
      .accountsStrict({
        ...newLot,
        seller: payer.publicKey,
        mint: a.mint,
        quoteMint: b.mint,
        source: a.ata,
        ...guardAccounts,
        ...programIds,
      })
      .remainingAccounts([readonly(pool)])
      .preInstructions([budget])
      .rpc();
    return newLot;
  };
  const lot = await buildLot(900000n),
    second = await buildLot(1800000n);
  sigs.create = lot.create;
  function bidFor(l, v) {
    return pd("bid", l.lot, v.owner);
  }
  const commit = async (l, v, deposit) =>
    auction.methods
      .commitBid(
        [...hash(u64(v.price), u64(v.qty), v.salt, v.owner.toBuffer())],
        bn(deposit),
      )
      .accountsStrict({
        bidder: v.owner,
        lot: l.lot,
        bid: bidFor(l, v),
        quoteVault: l.quoteVault,
        source: v.quoteDst,
        ...programIds,
      })
      .signers([v.wallet])
      .rpc();
  for (const v of bidders) await commit(lot, v, v.deposit);
  const low = { ...bidders[0], price: 600000n, qty: atoms };
  await commit(second, low, atoms);
  const fetchLot = (l) => auction.account.lot.fetch(l.lot);
  const swap = async (direction, amount) =>
    demo.methods
      .swap(direction, bn(amount), bn(1))
      .accountsStrict({
        pool,
        baseVault,
        quoteVault,
        user: payer.publicKey,
        userBase: a.ata,
        userQuote: b.ata,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();
  const move = () => swap(true, initial / 2n);
  const restore = async () => {
    const s = await demo.account.demoPool.fetch(pool);
    await swap(false, initial - BigInt(s.quote.toString()));
  };
  const guardLot = (l) =>
    auction.methods
      .guard()
      .accountsStrict({ lot: l.lot, ...guardAccounts })
      .remainingAccounts([readonly(pool)])
      .rpc();
  await publish();
  await move();
  sigs.pause = await guardLot(lot);
  const paused = await fetchLot(lot);
  assert.equal(Object.keys(paused.state)[0], "paused");
  assert.equal(paused.pauseCount, 1);
  await restore();
  await publish();
  sigs.resume = await guardLot(lot);
  const resumed = await fetchLot(lot);
  assert.notEqual(Object.keys(resumed.state)[0], "paused");
  const reveal = (l, v, salt = v.salt) =>
    auction.methods
      .revealBid(bn(v.price), bn(v.qty), [...salt])
      .accountsStrict({ lot: l.lot, bid: bidFor(l, v), bidder: v.owner })
      .signers([v.wallet])
      .rpc();
  await until(commitEnd);
  await reveal(second, low);
  await until(resumed.commitEndTs.toNumber());
  await assert.rejects(
    () => reveal(lot, bidders[0], randomBytes(32)),
    /Commitment|6004/,
  );
  for (const v of bidders.slice(0, 4)) await reveal(lot, v);
  await assert.rejects(() => reveal(lot, bidders[4]), /Deposit|6005/);
  const clear = (l, vs) =>
    auction.methods
      .clear()
      .accountsStrict({ lot: l.lot, ...guardAccounts })
      .remainingAccounts([
        readonly(pool),
        ...vs.map((v) => ({ ...readonly(bidFor(l, v)), isWritable: true })),
      ])
      .preInstructions([budget])
      .rpc();
  await until(resumed.revealEndTs.toNumber());
  await publish();
  await move();
  await assert.rejects(() => clear(lot, bidders), /OutOfBand|6003/);
  await restore();
  await publish();
  sigs.clear = await clear(lot, bidders);
  await clear(second, [low]);
  assert.equal(Object.keys((await fetchLot(second)).state)[0], "cancelled");
  const cleared = await fetchLot(lot);
  assert.equal(cleared.clearingPrice.toString(), "1100000");
  assert.equal(cleared.filledAmount.toString(), "10000000");
  const payBid = (l, v) =>
    auction.methods
      .settleBid()
      .accountsStrict({
        lot: l.lot,
        bid: bidFor(l, v),
        escrow: l.escrow,
        quoteVault: l.quoteVault,
        baseDest: v.baseDst,
        quoteDest: v.quoteDst,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();
  for (let i = 0; i < bidders.length; i++) {
    const v = bidders[i],
      want = [4n, 4n, 2n, 0n, 0n][i] * atoms;
    const before = (await getAccount(conn, v.quoteDst, "confirmed")).amount;
    await payBid(lot, v);
    const bid = await auction.account.bid.fetch(bidFor(lot, v));
    assert.equal(bid.filledQty.toString(), String(want));
    assert.equal((await getAccount(conn, v.baseDst, "confirmed")).amount, want);
    const charge =
      i === 4 ? (v.deposit * 500n) / 10000n : (want * 1100000n) / atoms;
    assert.equal(
      (await getAccount(conn, v.quoteDst, "confirmed")).amount - before,
      v.deposit - charge,
    );
  }
  await assert.rejects(() => payBid(lot, bidders[0]), /Phase|6002/);
  await payBid(second, low);
  const report = {
    version: 1,
    lot: lot.lot.toBase58(),
    mint: a.mint.toBase58(),
    quoteMint: b.mint.toBase58(),
    clearingPrice: cleared.clearingPrice.toString(),
    filled: cleared.filledAmount.toString(),
    bidders: cleared.bidCount,
    dumpValueHint: cleared.dumpValueHint.toString(),
    inputsHash: Buffer.from(cleared.feedInputsHash).toString("hex"),
  };
  const memoId = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
  const memoText = (digest) => "fair-exit:sha256:" + digest.toString("hex");
  const settle = (l, digest) =>
    auction.methods
      .settleSeller([...digest])
      .accountsStrict({
        lot: l.lot,
        escrow: l.escrow,
        quoteVault: l.quoteVault,
        seller: payer.publicKey,
        baseDest: a.ata,
        quoteDest: b.ata,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .postInstructions([
        new TransactionInstruction({
          programId: memoId,
          keys: [],
          data: Buffer.from(memoText(digest)),
        }),
      ])
      .rpc();
  const beforeSeller = (await getAccount(conn, b.ata, "confirmed")).amount;
  sigs.settle = await settle(lot, hash(JSON.stringify(report)));
  assert.equal(
    (await getAccount(conn, b.ata, "confirmed")).amount - beforeSeller,
    11050000n,
  );
  await settle(
    second,
    hash(JSON.stringify({ lot: second.lot.toBase58(), filled: "0" })),
  );
  assert.equal(Object.keys((await fetchLot(lot)).state)[0], "settled");
  console.log(JSON.stringify({ report, sigs }, null, 2));
  if (process.argv.includes("--certificate")) {
    const fs = require("node:fs");
    const path = require("node:path");
    const bytes = Buffer.from(JSON.stringify(report));
    const digest = hash(bytes);
    assert.deepEqual(Buffer.from((await fetchLot(lot)).reportHash), digest);
    let receipt;
    for (let i = 0; i < 15 && !receipt; i++) {
      receipt = await conn.getParsedTransaction(sigs.settle, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
      });
      if (!receipt) await delay(1000);
    }
    assert.ok(
      receipt?.transaction.message.instructions.some(
        (ix) => ix.programId.equals(memoId) && ix.parsed === memoText(digest),
      ),
      "Missing settlement memo",
    );
    const file = path.join(".local", "reports", report.lot + ".json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
    for (const step of ["create", "pause", "resume", "clear", "settle"]) {
      console.log(
        step,
        "https://explorer.solana.com/tx/" + sigs[step] + "?cluster=devnet",
      );
    }
    console.log(
      "certificate",
      "https://explorer.solana.com/address/" + report.lot + "?cluster=devnet",
    );
    console.log(
      "Verify in the desk",
      "http://localhost:3000/certificate/" + report.lot,
    );
    console.log("Verified report", file, "SHA-256", digest.toString("hex"));
  }
}
module.exports = { runAuction };
