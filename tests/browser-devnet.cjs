const fs = require("node:fs");
const { createRequire } = require("node:module");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const app = createRequire(require.resolve("../apps/web/package.json"));
const { chromium } = app("playwright-core");
const {
  Keypair,
  PublicKey,
  Connection,
  SystemProgram,
  Transaction,
  VersionedTransaction,
  sendAndConfirmTransaction,
} = app("@solana/web3.js");
const { getOrCreateAssociatedTokenAccount, mintTo, getAccount } =
  app("@solana/spl-token");
const rpc = new Connection("https://api.devnet.solana.com", "confirmed");
const base = new PublicKey("58prLtXFYtk8a8jvGcv6jXLRUfZ6b6n2ryZ2NmVEfs98"),
  quote = new PublicKey("5FzmvEQ3oWDqAyM3rMFpeP9jv6T9c9S3TCQ6c1DiUjXD"),
  pool = "J5EWnnhipqsWPKqRDb2np8Qhi534A981uPDRwe4JWpkc";
const url = "http://127.0.0.1:" + (process.env.DESK_TEST_PORT || 3000);
function refresh() {
  execFileSync(
    process.execPath,
    [
      require.resolve("tsx/cli"),
      "apps/keeper/src/cli.ts",
      "--network",
      "devnet",
      "--pool",
      pool,
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
}
// Wallet Standard exposes only the public address to the browser. Playwright
// signs locally with disposable devnet participants funded for this test run.
async function openWallet(browser, signer, name) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.setDefaultTimeout(45000);
  await page.exposeFunction("testSign", async (bytes) => {
    if (!page.url().startsWith(url + "/"))
      throw Error("Unexpected test origin");
    const tx = Transaction.from(Buffer.from(bytes));
    tx.partialSign(signer);
    return Array.from(tx.serialize({ requireAllSignatures: false }));
  });
  await page.addInitScript(
    ({ key, raw, name }) => {
      const account = {
        address: key,
        publicKey: Uint8Array.from(raw),
        chains: ["solana:devnet"],
        features: ["solana:signTransaction"],
      };
      const wallet = {
        version: "1.0.0",
        name,
        icon: "data:image/svg+xml;base64,PHN2Zy8+",
        chains: ["solana:devnet"],
        accounts: [account],
        features: {
          "standard:events": { version: "1.0.0", on: () => () => {} },
          "standard:connect": {
            version: "1.0.0",
            connect: async () => ({ accounts: [account] }),
          },
          "standard:disconnect": {
            version: "1.0.0",
            disconnect: async () => {},
          },
          "solana:signTransaction": {
            version: "1.0.0",
            supportedTransactionVersions: ["legacy", 0],
            signTransaction: async (...inputs) =>
              Promise.all(
                inputs.map(async (i) => ({
                  signedTransaction: Uint8Array.from(
                    await window.testSign([...i.transaction]),
                  ),
                })),
              ),
          },
        },
      };
      const register = ({ register }) => register(wallet);
      window.addEventListener("wallet-standard:app-ready", (e) =>
        register(e.detail),
      );
      window.dispatchEvent(
        new CustomEvent("wallet-standard:register-wallet", {
          detail: register,
        }),
      );
      localStorage.setItem("walletName", JSON.stringify(name));
    },
    {
      key: signer.publicKey.toBase58(),
      raw: [...signer.publicKey.toBytes()],
      name,
    },
  );
  return page;
}
async function open(page, path, name) {
  await page.goto(url + path);
  const select = page.getByRole("button", { name: /select wallet/i });
  if (await select.isVisible()) {
    await select.click();
    await page.getByRole("button", { name: new RegExp(name) }).click();
  }
}
async function submit(page, name, done) {
  await page.getByRole("button", { name, exact: true }).click();
  await Promise.race([
    done(),
    page
      .locator("main [role=alert]")
      .first()
      .waitFor({ state: "visible", timeout: 120000 })
      .then(async () => {
        throw Error(
          await page.locator("main [role=alert]").first().innerText(),
        );
      }),
  ]);
}
async function run() {
  const payer = Keypair.fromSecretKey(
    Uint8Array.from(
      JSON.parse(fs.readFileSync(".local/devnet-deployer.json", "utf8")),
    ),
  );
  const seller = Keypair.generate(),
    bidder = Keypair.generate();
  const browser = await chromium.launch({
    channel: process.env.DESK_BROWSER_CHANNEL || "msedge",
    headless: true,
  });
  try {
    const sp = await openWallet(browser, seller, "Desk test seller"),
      bp = await openWallet(browser, bidder, "Desk test bidder");
    await open(sp, "/", "Desk test seller");
    await sp.getByLabel("Devnet base mint").fill(base.toBase58());
    await sp.getByLabel("Lot size").fill("2");
    await submit(sp, "Check pool proceeds", () =>
      sp.getByLabel("Reserve per whole token").waitFor(),
    );
    await sendAndConfirmTransaction(
      rpc,
      new Transaction().add(
        ...[seller, bidder].map((k) =>
          SystemProgram.transfer({
            fromPubkey: payer.publicKey,
            toPubkey: k.publicKey,
            lamports: 25000000,
          }),
        ),
      ),
      [payer],
      { commitment: "confirmed" },
    );
    for (const [m, k, n] of [
      [base, seller, 2000000n],
      [quote, bidder, 4000000n],
    ]) {
      const a = await getOrCreateAssociatedTokenAccount(
        rpc,
        payer,
        m,
        k.publicKey,
        false,
        "confirmed",
      );
      await mintTo(rpc, payer, m, a.address, payer, n, [], {
        commitment: "confirmed",
      });
    }
    await sp.getByLabel("Commit window (seconds)").fill("80");
    await sp.getByLabel("Reveal window (seconds)").fill("55");
    refresh();
    await submit(sp, "Create auction", () =>
      sp.waitForURL("**/lots/*", { timeout: 60000 }),
    );
    const lot = sp.url().split("/").pop();
    console.log("Seller created lot", lot);
    await open(bp, "/lots/" + lot, "Desk test bidder");
    await bp.getByLabel("Bid price per token").fill("1.2");
    await bp.getByLabel("Bid quantity").fill("2");
    await bp.getByLabel("Quote deposit").fill("3");
    await submit(bp, "Commit bid", () =>
      bp.getByRole("button", { name: "Download bid backup" }).waitFor(),
    );
    const download = bp.waitForEvent("download");
    await bp.getByRole("button", { name: "Download bid backup" }).click();
    assert.ok((await download).suggestedFilename().includes(lot));
    console.log("Bid committed; backup downloaded");
    await bp
      .getByRole("button", { name: "Reveal bid", exact: true })
      .click({ timeout: 145000 });
    await bp.getByText("Wallet bid · Revealed").waitFor({ timeout: 35000 });
    await bp.waitForFunction(
      () =>
        Array.from(document.querySelectorAll("button")).some(
          (b) => b.textContent === "Clear auction" && !b.disabled,
        ),
      {},
      { timeout: 115000 },
    );
    refresh();
    await submit(bp, "Clear auction", () =>
      bp.getByRole("button", { name: "Claim bid" }).waitFor(),
    );
    await submit(bp, "Claim bid", () =>
      bp.getByText("Wallet bid · Claimed").waitFor(),
    );
    await submit(sp, "Settle seller", () =>
      sp.getByText("Solana devnet · settled").waitFor({ timeout: 60000 }),
    );
    await sp.getByRole("link", { name: /View results/ }).click();
    await submit(sp, "Verify report", () =>
      sp.getByText("Verified against the settled lot").waitFor(),
    );
    console.log("Browser auction settled and report verified", lot);
    await sp.goto(url + "/cases");
    await sp.getByRole("heading", { name: "Caveats" }).waitFor();
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
