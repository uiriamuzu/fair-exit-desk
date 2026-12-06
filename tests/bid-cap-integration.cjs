// Onchain bid cap: a lot accepts MAX_BIDS commitments and rejects the next with BidLimit.
// Run: node tests/feed-integration.cjs --devnet --bid-cap   (or without --devnet on a local validator)
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createHash, randomBytes } = require("node:crypto");
const { createRequire } = require("node:module");
const deps = createRequire(require.resolve("../apps/keeper/package.json"));
const { Keypair, PublicKey, SystemProgram, ComputeBudgetProgram, Transaction } = deps("@solana/web3.js");
const {
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
} = deps("@solana/spl-token");
const anchor = deps("@coral-xyz/anchor");
const bn = (n) => new anchor.BN(String(n));
const u64 = (n) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
};
const cap = Number(
  fs.readFileSync(require.resolve("../programs/fair-exit/src/lib.rs"), "utf8").match(/pub const MAX_BIDS\s*:\s*u8\s*=\s*(\d+)/)[1],
);
async function runBidCap({ conn, provider, payer, program, guard, demo, a, b, pool, config, feed, publish }) {
  const auction = program("fair_exit");
  const pd = (...seeds) =>
    PublicKey.findProgramAddressSync(seeds.map((s) => (typeof s === "string" ? Buffer.from(s) : Buffer.isBuffer(s) ? s : s.toBuffer())), auction.programId)[0];
  const slot = await conn.getSlot("confirmed"),
    now = await conn.getBlockTime(slot);
  if (now == null) throw Error("Missing chain time");
  const nonce = randomBytes(8).readBigUInt64LE(),
    lot = pd("lot", payer.publicKey, u64(nonce));
  const state = await demo.account.demoPool.fetch(pool),
    amount = 10_000_000n;
  const dump = (BigInt(state.quote.toString()) * amount) / (BigInt(state.base.toString()) + amount);
  await publish();
  await auction.methods
    .createLot({
      nonce: bn(nonce),
      amount: bn(amount),
      reservePrice: bn((dump * 1_000_000n) / amount),
      dumpValueHint: bn(dump),
      commitEndTs: bn(now + 3600),
      revealEndTs: bn(now + 7200),
      forfeitBps: 0,
    })
    .accountsStrict({
      lot, escrow: pd("escrow", lot), quoteVault: pd("cash", lot), seller: payer.publicKey,
      mint: a.mint, quoteMint: b.mint, source: a.ata, config, feed, depthProgram: guard.programId,
      tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    })
    .remainingAccounts([{ pubkey: pool, isSigner: false, isWritable: false }])
    .preInstructions([ComputeBudgetProgram.setComputeUnitLimit({ units: 600000 })])
    .rpc();
  console.log("Cap lot", lot.toBase58(), "cap", cap);
  // Fund cap+1 disposable bidders in batches: SOL for the bid account, an ATA and one quote atom.
  const bidders = Array.from({ length: cap + 1 }, () => Keypair.generate());
  for (let i = 0; i < bidders.length; i += 5) {
    const tx = new Transaction();
    for (const w of bidders.slice(i, i + 5)) {
      const ata = getAssociatedTokenAddressSync(b.mint, w.publicKey);
      tx.add(
        SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: w.publicKey, lamports: 3_000_000 }),
        createAssociatedTokenAccountIdempotentInstruction(payer.publicKey, ata, w.publicKey, b.mint),
        createMintToInstruction(b.mint, ata, payer.publicKey, 1),
      );
    }
    await provider.sendAndConfirm(tx);
  }
  const commit = (w) =>
    auction.methods
      .commitBid([...createHash("sha256").update(randomBytes(32)).digest()], bn(1))
      .accountsStrict({
        bidder: w.publicKey, lot, bid: pd("bid", lot, w.publicKey), quoteVault: pd("cash", lot),
        source: getAssociatedTokenAddressSync(b.mint, w.publicKey),
        tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
      })
      .signers([w])
      .rpc();
  for (const w of bidders.slice(0, cap)) await commit(w);
  assert.equal((await auction.account.lot.fetch(lot)).bidCount, cap);
  await assert.rejects(() => commit(bidders[cap]), /BidLimit/);
  assert.equal((await auction.account.lot.fetch(lot)).bidCount, cap);
  console.log("Accepted", cap, "commitments and rejected commitment", cap + 1, "with BidLimit");
}
module.exports = { runBidCap };
