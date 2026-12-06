const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createRequire } = require("node:module");
const fromKeeper = createRequire(
  require.resolve("../apps/keeper/package.json"),
);
const anchor = fromKeeper("@coral-xyz/anchor");
const { Keypair, Connection, PublicKey, SystemProgram } =
  fromKeeper("@solana/web3.js");
const {
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
  TOKEN_PROGRAM_ID,
} = fromKeeper("@solana/spl-token");
const { createHash } = require("node:crypto");
const bn = (n) => new anchor.BN(String(n));
const devnet = process.argv.includes("--devnet");
const rpc = devnet
  ? process.env.DEVNET_RPC_URL || "https://api.devnet.solana.com"
  : process.env.ANCHOR_PROVIDER_URL || "http://127.0.0.1:8899";
const commitment = "confirmed";
const judge = process.argv.includes('--judge');
const payer = judge ? require('../scripts/judge.cjs').judgeWallet() : Keypair.fromSecretKey(
  Uint8Array.from(
    JSON.parse(
      fs.readFileSync(
        process.env.FAIR_EXIT_KEEPER_KEYPAIR || ".local/devnet-deployer.json",
      ),
    ),
  ),
);
// Public devnet rate-limits bursts. Retry 429 and 5xx with jittered backoff (up to ~2 minutes)
// instead of web3.js's five short retries, which a judge run can exhaust.
const delayMs = (ms) => new Promise((done) => setTimeout(done, ms));
async function patientFetch(url, init) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, init);
    } catch (e) {
      if (attempt >= 8) throw e;
    }
    if (res && res.status !== 429 && res.status < 500) return res;
    if (attempt >= 8) return res;
    if (attempt === 2) console.log("Devnet RPC is rate limiting; waiting and retrying…");
    await delayMs(Math.min(30000, 750 * 2 ** attempt) * (0.5 + Math.random()));
  }
}
const conn = new Connection(rpc, {
  commitment,
  disableRetryOnRateLimit: true,
  fetch: patientFetch,
});
const provider = new anchor.AnchorProvider(conn, new anchor.Wallet(payer), {
  commitment,
  preflightCommitment: commitment,
});
const program = (n) =>
  new anchor.Program(
    JSON.parse(
      fs.readFileSync(
        (devnet ? "apps/web/lib/idl/" : "target/idl/") + n + ".json",
      ),
    ),
    provider,
  );
const guard = program("depth_feed"),
  demo = program("demo_pool");
const pda = (id, ...seeds) =>
  PublicKey.findProgramAddressSync(
    seeds.map((s) => (typeof s === "string" ? Buffer.from(s) : s.toBuffer())),
    id,
  )[0];
const readonly = (pubkey) => ({ pubkey, isWritable: false, isSigner: false });
async function run() {
  if (judge && devnet) await require('../scripts/judge.cjs').fundJudge(conn,payer.publicKey);
  if (devnet && !judge) {
    const existing = await guard.account.config.fetchNullable(
      pda(guard.programId, "config"),
    );
    if (existing && !existing.keeper.equals(payer.publicKey)) {
      throw Error(
        "The selected signer cannot publish to this deployment. Use its configured devnet keeper: " +
          existing.keeper.toBase58(),
      );
    }
  }
  if (!devnet)
    assert.ok(
      rpc.includes("localhost") || rpc.includes("127.0.0.1"),
      "Use local validator for the integration suite",
    );
  const createAsset = async () => {
    const mintKey = Keypair.generate();
    const mint = await createMint(
      conn,
      payer,
      payer.publicKey,
      null,
      6,
      mintKey,
      { commitment },
    );
    const ata = await getOrCreateAssociatedTokenAccount(
      conn,
      payer,
      mint,
      payer.publicKey,
      false,
      commitment,
    );
    await mintTo(conn, payer, mint, ata.address, payer, 100000000000n, [], {
      commitment,
    });
    return { mint, mintKey, ata: ata.address };
  };
  const a = await createAsset(),
    b = await createAsset();
  const config = pda(guard.programId, "config"),
    feed = pda(guard.programId, "feed", a.mint);
  const pool = pda(demo.programId, "pool", a.mint, b.mint);
  const baseVault = pda(demo.programId, "base", pool),
    quoteVault = pda(demo.programId, "quote", pool);
  const maxSlots = devnet ? 300 : 16;
  if (!(await conn.getAccountInfo(config))) {
    const { owner: loader } = await conn.getAccountInfo(guard.programId);
    const programData = PublicKey.findProgramAddressSync(
      [guard.programId.toBuffer()],
      loader,
    )[0];
    await guard.methods
      .initConfig(payer.publicKey, bn(maxSlots))
      .accountsStrict({
        config,
        program: guard.programId,
        programData,
        admin: payer.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  }
  const initial = 10000000000n;
  await demo.methods
    .createPool(bn(initial), bn(initial))
    .accountsStrict({
      mint: a.mint,
      quoteMint: b.mint,
      pool,
      baseVault,
      quoteVault,
      baseSource: a.ata,
      quoteSource: b.ata,
      payer: payer.publicKey,
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
  const state = await conn.getAccountInfoAndContext(pool);
  const s = demo.coder.accounts.decode("demoPool", state.value.data);
  const base = BigInt(s.base.toString()),
    quote = BigInt(s.quote.toString());
  const slot = state.context.slot;
  const ref = (quote << 64n) / base;
  const inputsHash = [
    ...createHash("sha256")
      .update(
        JSON.stringify({
          pool: pool.toBase58(),
          slot,
          base: String(base),
          quote: String(quote),
          version: 1,
        }),
      )
      .digest(),
  ];
  const publish = (health = 0) => judge ? guard.methods.refreshDemoFeed(b.mint).accountsStrict({payer:payer.publicKey,mint:a.mint,pool,feed,systemProgram:SystemProgram.programId}).signers([a.mintKey]).rpc() :
    guard.methods
      .upsertFeed({
        mint: a.mint,
        quoteMint: b.mint,
        pools: [pool, ...Array(3).fill(PublicKey.default)],
        poolKinds: [1, 0, 0, 0],
        poolCount: 1,
        refSpotQ64: bn(ref),
        bandBps: 300,
        health,
        inputsHash,
        depthTokens: [100n, 200n, 500n].map((bps) =>
          bn((base * bps) / (10000n - bps)),
        ),
      })
      .accountsStrict({
        config,
        feed,
        keeper: payer.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  const check = (account = pool) =>
    guard.methods
      .checkPrice(a.mint)
      .accountsStrict({ config, feed })
      .remainingAccounts([readonly(account)])
      .rpc();
  let update;
  if (devnet && !judge) {
    const { execFileSync } = require("node:child_process");
    const output = execFileSync(
      process.execPath,
      [
        require.resolve("tsx/cli"),
        "apps/keeper/src/cli.ts",
        "--network",
        "devnet",
        "--pool",
        pool.toBase58(),
      ],
      { encoding: "utf8" },
    );
    const receipt = JSON.parse(output);
    assert.equal(receipt.feed, feed.toBase58());
    update = receipt.transaction;
  } else {
    update = await publish();
  }
  console.log(
    "Keeper update",
    update,
    "pool",
    pool.toBase58(),
    "mint",
    a.mint.toBase58(),
  );
  console.log("Healthy check", await check());
  if (process.argv.includes("--bid-cap")) {
    await require("./bid-cap-integration.cjs").runBidCap({ conn, provider, payer, program, guard, demo, a, b, pool, config, feed, publish });
    return;
  }
  if(process.argv.includes('--live')){
    await require('../scripts/open-live.cjs').openLive({conn,program,provider,payer,a,b,pool,config,feed,guard,demo});return;
  }
  if (process.argv.includes("--auction")) {
    await require("./auction-integration.cjs").runAuction({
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
    });
    return;
  }
  await demo.methods
    .callGuard(a.mint)
    .accountsStrict({ config, feed, depthProgram: guard.programId })
    .remainingAccounts([readonly(pool)])
    .rpc();
  await assert.rejects(() => check(b.mint), /WrongPool|6004/);
  await publish(2);
  await assert.rejects(() => check(), /BadHealth|6002/);
  await publish();
  await demo.methods
    .swap(true, bn(initial / 2n), bn(1))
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
  await assert.rejects(() => check(), /OutOfBand|6003/);
  if (!devnet) {
    const start = await conn.getSlot(commitment);
    while ((await conn.getSlot(commitment)) <= start + maxSlots)
      await new Promise((done) => setTimeout(done, 400));
    await assert.rejects(() => check(), /Stale|6001/);
  }
  console.log("Depth feed integration passed on", rpc);
}
run().then(()=>{if(judge)require('../scripts/judge.cjs').archiveJudge(payer)}).catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
