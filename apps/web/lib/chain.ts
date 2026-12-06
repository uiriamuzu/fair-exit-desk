import { AnchorProvider, BN, Program, type Wallet } from "@coral-xyz/anchor";
import {
  Connection,
  PublicKey,
  SystemProgram,
  ComputeBudgetProgram,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountIdempotentInstruction,
  TOKEN_PROGRAM_ID,
  getMint,
} from "@solana/spl-token";
import { Buffer } from "buffer";
import auctionIdl from "./idl/fair_exit.json";
import guardIdl from "./idl/depth_feed.json";
import poolIdl from "./idl/demo_pool.json";
import type { FairExit } from "./idl/fair_exit";
import type { DepthFeed } from "./idl/depth_feed";
import type { DemoPool } from "./idl/demo_pool";
export const connection = new Connection(
  process.env.NEXT_PUBLIC_DEVNET_RPC_URL || "https://api.devnet.solana.com",
  "confirmed",
);
export const address = (s: string) => new PublicKey(s.trim());
const provider = { connection };
export const auction = new Program<FairExit>(
  auctionIdl as unknown as FairExit,
  provider,
);
export const guard = new Program<DepthFeed>(
  guardIdl as unknown as DepthFeed,
  provider,
);
export const demo = new Program<DemoPool>(
  poolIdl as unknown as DemoPool,
  provider,
);
type SignerWallet = Pick<
  Wallet,
  "publicKey" | "signTransaction" | "signAllTransactions"
>;
export const signed = (wallet: SignerWallet) =>
  new Program<FairExit>(
    auctionIdl as unknown as FairExit,
    new AnchorProvider(connection, wallet, {
      commitment: "confirmed",
      preflightCommitment: "confirmed",
    }),
  );
const bn = (v: bigint | number) => new BN(v.toString());
export const le = (v: bigint) => bn(v).toArrayLike(Buffer, "le", 8);
function pda(program: PublicKey, ...seeds: (PublicKey | string | Buffer)[]) {
  return PublicKey.findProgramAddressSync(
    seeds.map((x) =>
      typeof x === "string"
        ? Buffer.from(x)
        : Buffer.isBuffer(x)
          ? x
          : x.toBuffer(),
    ),
    program,
  )[0];
}
export const bidAddress = (lot: PublicKey, bidder: PublicKey) =>
  pda(auction.programId, "bid", lot, bidder);
export const lotAddress = (seller: PublicKey, nonce: bigint) =>
  pda(auction.programId, "lot", seller, le(nonce));
export const ro = (pubkey: PublicKey) => ({
  pubkey,
  isWritable: false,
  isSigner: false,
});
export const txLink = (s: string) =>
  "https://explorer.solana.com/tx/" + s + "?cluster=devnet";
export const accountLink = (s: string) =>
  "https://explorer.solana.com/address/" + s + "?cluster=devnet";
export const hex = (b: ArrayLike<number>) =>
  Buffer.from(Array.from(b)).toString("hex");
export function amount(s: string, decimals: number) {
  if (!/^\d+(\.\d+)?$/.test(s)) throw Error("Enter a positive decimal amount");
  const [whole, frac = ""] = s.split(".");
  if (frac.length > decimals) throw Error("Too many decimal places");
  const n = BigInt(whole + frac.padEnd(decimals, "0"));
  if (n <= 0n || n > 18446744073709551615n)
    throw Error("Amount outside token range");
  return n;
}
export function units(v: bigint | string, decimals: number) {
  const n = BigInt(v),
    power = 10n ** BigInt(decimals);
  return (
    (n / power).toString() +
    (decimals > 0 ? "." + String(n % power).padStart(decimals, "0") : "")
  );
}
export type LotData = Awaited<ReturnType<typeof auction.account.lot.fetch>>;
export async function market(mint: PublicKey) {
  const feed = pda(guard.programId, "feed", mint),
    config = pda(guard.programId, "config");
  const state = await guard.account.tokenFeed.fetch(feed);
  const pools = state.pools.slice(0, state.poolCount);
  return {
    feed,
    config,
    state,
    pools,
    remaining: pools.map(ro),
    accounts: { feed, config, depthProgram: guard.programId },
  };
}
export async function demoQuote(mint: PublicKey, qty: string) {
  const m = await market(mint);
  if (m.pools.length !== 1 || m.state.poolKinds[0] !== 1)
    throw Error("Demo pricing requires its constant-product pool");
  const [pool, tokenMint] = await Promise.all([
    demo.account.demoPool.fetch(m.pools[0]),
    getMint(connection, mint),
  ]);
  const atom = amount(qty, tokenMint.decimals),
    base = BigInt(pool.base.toString()),
    quote = BigInt(pool.quote.toString());
  if (base <= 0n || quote <= 0n) throw Error("Pool liquidity missing");
  const dump = (atom * quote) / (base + atom),
    reserve = (dump * 10n ** BigInt(tokenMint.decimals) + atom - 1n) / atom;
  return {
    m,
    tokenMint,
    atom,
    dump,
    reserve,
    hash: hex(m.state.inputsHash),
    pool: m.pools[0].toBase58(),
    base,
    quote,
  };
}
export async function createLot(
  wallet: SignerWallet,
  mint: PublicKey,
  qty: string,
  price: string,
  commitSeconds: number,
  revealSeconds: number,
) {
  const q = await demoQuote(mint, qty);
  const nonce = BigInt("0x" + hex(crypto.getRandomValues(new Uint8Array(8))));
  const lot = lotAddress(wallet.publicKey, nonce),
    escrow = pda(auction.programId, "escrow", lot),
    cash = pda(auction.programId, "cash", lot);
  const now = await connection.getBlockTime(
    await connection.getSlot("confirmed"),
  );
  if (now === null) throw Error("Chain time unavailable");
  const sig = await signed(wallet)
    .methods.createLot({
      nonce: bn(nonce),
      amount: bn(q.atom),
      reservePrice: bn(price ? amount(price, 6) : q.reserve),
      dumpValueHint: bn(q.dump),
      commitEndTs: bn(now + commitSeconds),
      revealEndTs: bn(now + commitSeconds + revealSeconds),
      forfeitBps: 500,
    })
    .accountsStrict({
      lot,
      escrow,
      quoteVault: cash,
      mint,
      quoteMint: q.m.state.quoteMint,
      seller: wallet.publicKey,
      source: getAssociatedTokenAddressSync(mint, wallet.publicKey),
      ...q.m.accounts,
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .remainingAccounts(q.m.remaining)
    .preInstructions([
      ComputeBudgetProgram.setComputeUnitLimit({ units: 600000 }),
    ])
    .rpc();
  return { lot: lot.toBase58(), sig };
}
export interface Backup {
  version: 1;
  lot: string;
  bidder: string;
  price: string;
  qty: string;
  salt: string;
}
export const storageKey = (lot: PublicKey, bidder: PublicKey) =>
  "fair-exit:devnet:" + lot.toBase58() + ":" + bidder.toBase58();
export async function digest(...parts: Uint8Array[]) {
  const bytes = Uint8Array.from(Buffer.concat(parts));
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}
export function validBackup(value: Backup, lot: PublicKey, bidder: PublicKey) {
  if (
    value.version !== 1 ||
    value.lot !== lot.toBase58() ||
    value.bidder !== bidder.toBase58() ||
    !/^\d+$/.test(value.price) ||
    !/^\d+$/.test(value.qty) ||
    !/^[a-f0-9]{64}$/.test(value.salt)
  )
    throw Error("Bid backup does not match this lot and wallet");
  return value;
}
export async function commitBid(
  wallet: SignerWallet,
  lot: PublicKey,
  state: LotData,
  priceIn: string,
  qtyIn: string,
  depositIn: string,
) {
  const price = amount(priceIn, 6),
    qty = amount(qtyIn, state.decimals),
    deposit = amount(depositIn, 6),
    unit = 10n ** BigInt(state.decimals);
  if (deposit < (price * qty + unit - 1n) / unit)
    throw Error("Deposit must cover the bid value");
  const backup: Backup = {
    version: 1,
    lot: lot.toBase58(),
    bidder: wallet.publicKey.toBase58(),
    price: String(price),
    qty: String(qty),
    salt: hex(crypto.getRandomValues(new Uint8Array(32))),
  };
  const key = storageKey(lot, wallet.publicKey);
  if (
    await auction.account.bid.fetchNullable(bidAddress(lot, wallet.publicKey))
  )
    throw Error("This wallet already committed");
  const saved = localStorage.getItem(key);
  if (saved) {
    const old = validBackup(JSON.parse(saved), lot, wallet.publicKey);
    if (old.price !== backup.price || old.qty !== backup.qty)
      throw Error("A pending backup exists for a different bid");
    backup.salt = old.salt;
  }
  localStorage.setItem(key, JSON.stringify(backup));
  const commitment = await digest(
    le(price),
    le(qty),
    Buffer.from(backup.salt, "hex"),
    wallet.publicKey.toBuffer(),
  );
  const sig = await signed(wallet)
    .methods.commitBid(Array.from(commitment), bn(deposit))
    .accountsStrict({
      lot,
      bid: bidAddress(lot, wallet.publicKey),
      bidder: wallet.publicKey,
      quoteVault: state.quoteVault,
      source: getAssociatedTokenAddressSync(state.quoteMint, wallet.publicKey),
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
  return { sig, backup };
}
export async function reveal(
  wallet: SignerWallet,
  lot: PublicKey,
  backup: Backup,
) {
  validBackup(backup, lot, wallet.publicKey);
  return signed(wallet)
    .methods.revealBid(
      bn(BigInt(backup.price)),
      bn(BigInt(backup.qty)),
      Array.from(Buffer.from(backup.salt, "hex")),
    )
    .accountsStrict({
      lot,
      bid: bidAddress(lot, wallet.publicKey),
      bidder: wallet.publicKey,
    })
    .rpc();
}
export async function applyGuard(
  wallet: SignerWallet,
  lot: PublicKey,
  state: LotData,
) {
  const m = await market(state.mint);
  return signed(wallet)
    .methods.guard()
    .accountsStrict({ lot, ...m.accounts })
    .remainingAccounts(m.remaining)
    .rpc();
}
export async function clearLot(
  wallet: SignerWallet,
  lot: PublicKey,
  state: LotData,
) {
  const m = await market(state.mint);
  const bids = await auction.account.bid.all([
    { memcmp: { offset: 8, bytes: lot.toBase58() } },
  ]);
  return signed(wallet)
    .methods.clear()
    .accountsStrict({ lot, ...m.accounts })
    .remainingAccounts([
      ...m.remaining,
      ...bids.map((b) => ({ ...ro(b.publicKey), isWritable: true })),
    ])
    .preInstructions([
      ComputeBudgetProgram.setComputeUnitLimit({ units: 1200000 }),
    ])
    .rpc();
}
export function certificate(lot: PublicKey, s: LotData) {
  return {
    version: 1,
    lot: lot.toBase58(),
    mint: s.mint.toBase58(),
    quoteMint: s.quoteMint.toBase58(),
    clearingPrice: s.clearingPrice.toString(),
    filled: s.filledAmount.toString(),
    bidders: s.bidCount,
    dumpValueHint: s.dumpValueHint.toString(),
    inputsHash: hex(s.feedInputsHash),
  };
}
export async function claim(
  wallet: SignerWallet,
  lot: PublicKey,
  state: LotData,
  seller = false,
) {
  const owner = wallet.publicKey,
    baseDest = getAssociatedTokenAddressSync(state.mint, owner),
    quoteDest = getAssociatedTokenAddressSync(state.quoteMint, owner);
  const ix = [
    createAssociatedTokenAccountIdempotentInstruction(
      owner,
      baseDest,
      owner,
      state.mint,
    ),
    createAssociatedTokenAccountIdempotentInstruction(
      owner,
      quoteDest,
      owner,
      state.quoteMint,
    ),
  ];
  const accounts = {
    lot,
    escrow: state.escrow,
    quoteVault: state.quoteVault,
    baseDest,
    quoteDest,
    tokenProgram: TOKEN_PROGRAM_ID,
  };
  const client = signed(wallet);
  if (!seller)
    return client.methods
      .settleBid()
      .accountsStrict({ ...accounts, bid: bidAddress(lot, owner) })
      .preInstructions(ix)
      .rpc();
  const bytes = await digest(
    new TextEncoder().encode(JSON.stringify(certificate(lot, state))),
  );
  return client.methods
    .settleSeller(Array.from(bytes))
    .accountsStrict({ ...accounts, seller: owner })
    .preInstructions(ix)
    .postInstructions([
      new TransactionInstruction({
        programId: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
        keys: [],
        data: Buffer.from("fair-exit:sha256:" + hex(bytes)),
      }),
    ])
    .rpc();
}
