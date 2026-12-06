import { readFileSync } from "node:fs";
import { Keypair, Connection, PublicKey, SystemProgram } from "@solana/web3.js";
import { createRequire } from "node:module";
import { inputsHash } from "@fair-exit/depth-engine";
const { BN, AnchorProvider, Wallet, Program } = createRequire(import.meta.url)(
  "@coral-xyz/anchor",
) as typeof import("@coral-xyz/anchor");
const bn = (n: bigint | number) => new BN(n.toString());
const root = new URL("../../../", import.meta.url);
const key = (s: string) => Buffer.from(s);
export const devnetPolicy = {
  version: 1,
  bandBps: 300,
  maxStalenessSlots: 300,
  slippageBps: [100, 200, 500],
} as const;

export function devnetClient() {
  const payer = Keypair.fromSecretKey(
    Uint8Array.from(
      JSON.parse(
        readFileSync(
          process.env.FAIR_EXIT_KEEPER_KEYPAIR ||
            new URL(".local/devnet-deployer.json", root),
          "utf8",
        ),
      ),
    ),
  );
  const connection = new Connection(
    "https://api.devnet.solana.com",
    "confirmed",
  );
  const provider = new AnchorProvider(connection, new Wallet(payer), {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  const load = (file: string) =>
    new Program(
      JSON.parse(
        readFileSync(
          new URL("apps/web/lib/idl/" + file + ".json", root),
          "utf8",
        ),
      ),
      provider,
    );
  return {
    payer,
    connection,
    provider,
    feed: load("depth_feed"),
    demo: load("demo_pool"),
  };
}
export function devnetInputs(
  mint: string,
  quoteMint: string,
  address: string,
  slot: number,
  base: bigint,
  quote: bigint,
) {
  if (base <= 0n || quote <= 0n) throw new Error("Missing devnet liquidity");
  const spot = (quote << 64n) / base;
  if (spot === 0n) throw new Error("Spot below Q64 resolution");
  const depth = devnetPolicy.slippageBps.map(
    (b) => (base * BigInt(b)) / BigInt(10000 - b),
  );
  // The demo program has no liquidity-withdraw instruction. Nonzero, SPL-backed
  // reserves therefore use a separate fixture policy from mainnet token risk.
  const inputs = {
    mint,
    quoteMint,
    address,
    slot,
    base: String(base),
    quote: String(quote),
    policy: devnetPolicy,
  };
  return { inputs, hash: inputsHash(inputs), spot, depth };
}
export async function postDevnet(address: string) {
  const { connection, feed, demo, payer } = devnetClient();
  const pool = new PublicKey(address);
  const { value, context } = await connection.getAccountInfoAndContext(
    pool,
    "confirmed",
  );
  if (!value?.owner.equals(demo.programId))
    throw new Error("Expected this deployment's devnet demo pool");
  const p = demo.coder.accounts.decode("demoPool", value.data);
  const state = devnetInputs(
    p.mint.toBase58(),
    p.quoteMint.toBase58(),
    address,
    context.slot,
    BigInt(p.base.toString()),
    BigInt(p.quote.toString()),
  );
  const config = PublicKey.findProgramAddressSync(
    [key("config")],
    feed.programId,
  )[0];
  const tokenFeed = PublicKey.findProgramAddressSync(
    [key("feed"), p.mint.toBuffer()],
    feed.programId,
  )[0];
  if (!(await connection.getAccountInfo(config))) {
    const loader = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");
    const programData = PublicKey.findProgramAddressSync(
      [feed.programId.toBuffer()],
      loader,
    )[0];
    await feed.methods
      .initConfig(payer.publicKey, bn(devnetPolicy.maxStalenessSlots))
      .accountsStrict({
        admin: payer.publicKey,
        program: feed.programId,
        programData,
        config,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  }
  const tx = await feed.methods
    .upsertFeed({
      mint: p.mint,
      quoteMint: p.quoteMint,
      pools: [pool, ...Array(3).fill(PublicKey.default)],
      poolKinds: [1, 0, 0, 0],
      poolCount: 1,
      refSpotQ64: bn(state.spot),
      bandBps: devnetPolicy.bandBps,
      depthTokens: state.depth.map(bn),
      health: 0,
      inputsHash: [...Buffer.from(state.hash, "hex")],
    })
    .accountsStrict({
      keeper: payer.publicKey,
      config,
      feed: tokenFeed,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
  return {
    inputs: state.inputs,
    inputsHash: state.hash,
    transaction: tx,
    feed: tokenFeed.toBase58(),
  };
}
