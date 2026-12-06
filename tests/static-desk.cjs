// Browser smoke test for the static (hosted) desk. Build it first with `pnpm desk:export`.
// Usage: node tests/static-desk.cjs [https://hosted-url/base]
// Without a URL it serves apps/web/out locally under /fair-exit-desk-demo.
// Needs Microsoft Edge or Chrome (set DESK_BROWSER_CHANNEL=chrome) and devnet RPC access.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const { chromium } = createRequire(require.resolve("../apps/web/package.json"))("playwright-core");
const live = require("../apps/web/live.json");
const prefix = "/fair-exit-desk-demo";
const settled = "AbVhUN4Yt9aUqCrsqQ8wGXSTG58RAtsW14JNNWAFDbCc";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
function serve() {
  const root = path.resolve("apps/web/out");
  if (!fs.existsSync(path.join(root, "index.html"))) throw Error("Run pnpm desk:export first");
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    if (!url.pathname.startsWith(prefix)) return res.writeHead(404).end();
    let file = path.join(root, decodeURIComponent(url.pathname.slice(prefix.length)));
    if (!file.startsWith(root)) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}
async function run() {
  let server, base = process.argv[2];
  if (!base) {
    server = await serve();
    base = "http://127.0.0.1:" + server.address().port + prefix;
  }
  base = base.replace(/\/$/, "");
  const browser = await chromium.launch({ channel: process.env.DESK_BROWSER_CHANNEL || "msedge" });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.on("pageerror", (e) => errors.push(String(e)));
    // Seller view: recorded mainnet report with the Jupiter cross-check and attribution.
    await page.goto(base + "/");
    await page.getByRole("button", { name: "Recorded ANSEM" }).click();
    await page.getByText("How we priced this").waitFor({ timeout: 30000 });
    assert.ok(await page.getByText("Jupiter USD").count(), "Jupiter column");
    assert.ok(await page.getByText("Data: CoinGecko").count(), "CoinGecko attribution");
    assert.match(await page.locator("body").innerText(), /admitted of \d[\d,]* pools found/);
    assert.ok(await page.getByText("Partial depth.").count(), "Partial depth label");
    assert.ok(await page.getByRole("heading", { name: /Rejected pools \(\d+\)/ }).count(), "Rejected pool summary");
    await page.locator("figure.depthchart rect").nth(2).focus();
    assert.match(await page.locator(".chart-tip").innerText(), /\$100k sale · pools [\d.]+% · Jupiter [\d.]+%/);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(width <= 400, "No horizontal page overflow on a phone viewport (" + width + "px)");
    console.log("Recorded ANSEM report rendered on a 390px viewport");
    // Hosted page cannot reach the private pricing API and must say so.
    await page.getByRole("textbox").first().fill("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263");
    await page.getByRole("button", { name: /Price the block/ }).click();
    const alert = page.locator("p[role=alert]:not(#__next-route-announcer__)");
    await alert.waitFor({ timeout: 10000 });
    console.log("Live pricing shows an explicit error state:", (await alert.innerText()).slice(0, 80));
    // "Open a lot" navigates to the lot page on both server and static builds.
    await page.getByLabel("Lot address").fill(live.lot);
    await page.getByRole("button", { name: "View auction" }).click();
    await page.waitForURL(/lots\/|view-lot/, { timeout: 15000 });
    await page.getByRole("heading", { name: "Auction lot" }).waitFor({ timeout: 60000 });
    console.log("Open-a-lot form reached", page.url());
    // Settled auction certificate verifies against the onchain hash.
    await page.goto(base + "/view-certificate/?lot=" + settled);
    await page.getByRole("button", { name: "Verify report" }).click({ timeout: 60000 });
    await page.getByText("Verified against the settled lot").waitFor({ timeout: 30000 });
    console.log("Settled certificate verified", settled);
    // Live auction page reads the published lot.
    await page.goto(base + "/live/");
    await page.getByRole("status").filter({ hasText: /Accepting commitments|closed/ }).waitFor({ timeout: 60000 });
    console.log("Live lot status:", await page.getByRole("status").innerText());
    await page.goto(base + "/view-lot/?lot=" + live.lot);
    await page.getByText(/^\d+ slots \(/).waitFor({ timeout: 60000 });
    for (const label of ["Feed health", "Guard band", "Depth at 1% / 2% / 5% slippage", "Mint authority", "Pool dump value for the lot"])
      assert.ok(await page.getByText(label, { exact: true }).count(), "Risk card shows " + label);
    const lotWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(lotWidth <= 400, "Lot page fits a phone viewport (" + lotWidth + "px)");
    console.log("Live lot risk card loaded");
    // Case studies and their evidence files.
    await page.goto(base + "/cases/");
    await page.getByText(/caveat/i).first().waitFor({ timeout: 10000 });
    const href = await page.locator("a[href$='ansem.json']").first().getAttribute("href");
    const evidence = await page.request.get(new URL(href, page.url()).toString());
    assert.equal(evidence.status(), 200, "Evidence file served");
    console.log("Cases page and evidence link OK");
    assert.deepEqual(errors, [], "No uncaught page errors");
  } finally {
    await browser.close();
    server?.close();
  }
}
run().then(() => console.log("Static desk checks passed"), (e) => { console.error(e); process.exit(1); });
