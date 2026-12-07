import { z } from "zod";

const numeric = z
  .union([z.number(), z.string().regex(/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i)])
  .pipe(z.coerce.number().finite());
const field = numeric.nullish().transform((n) => n ?? null);
const relation = z.object({ data: z.object({ id: z.string() }) });
const pool = z.object({
  attributes: z.object({
    address: z.string(),
    name: z.string(),
    pool_created_at: z.string().nullable(),
    reserve_in_usd: field,
    volume_usd: z.object({ h24: field, h1: field }),
    base_token_price_usd: field,
    quote_token_price_usd: field,
    pool_fee_percentage: field,
  }),
  relationships: z.object({
    base_token: relation,
    quote_token: relation,
    dex: relation,
  }),
});
export type Pool = z.infer<typeof pool>;
const info = z.object({
  address: z.string(),
  gt_score: field,
  decimals: field,
  mint_authority: z.string().nullish(),
  freeze_authority: z.string().nullish(),
  holders: z
    .object({
      count: field,
      distribution_percentage: z.object({ top_10: field }).nullish(),
    })
    .nullish(),
});
const trade = z.object({ is_anomalous: z.boolean() });
const event = z.object({
  kind: z.string(),
  block_timestamp: z.string().datetime({ offset: true }),
  volume_in_usd: field,
});
const candle = z.tuple([numeric, numeric, numeric, numeric, numeric, numeric]);
const cursorMeta = z.object({ next_cursor: z.string().nullable() });
const network = "/onchain/networks/solana/";
const addr = encodeURIComponent;

export class CoinGecko {
  requests = 0;
  private cache = new Map<
    string,
    { until: number; promise: Promise<unknown> }
  >();
  constructor(
    private key: string,
    private http: typeof fetch = fetch,
    private ttlMs = 60_000,
    private sleep = (ms: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, ms)),
  ) {
    if (!key) throw new Error("Missing CG_API_KEY in .env");
  }

  private async load(url: URL) {
    for (let retry = 0; ; retry++) {
      this.requests++;
      let response: Response;
      try {
        response = await this.http(url, {
          headers: { "x-cg-pro-api-key": this.key },
          redirect: "error",
          signal: AbortSignal.timeout(30_000),
        });
      } catch {
        if (retry >= 3)
          throw new Error("CoinGecko connection failed for " + url.pathname);
        await this.sleep(500 * 2 ** retry);
        continue;
      }
      if (response.ok) return response.json() as Promise<unknown>;
      if ((response.status !== 429 && response.status < 500) || retry >= 4)
        throw new Error(
          "CoinGecko HTTP " + response.status + " for " + url.pathname,
        );
      const after = response.headers.get("retry-after");
      const delay =
        after && !Number.isNaN(Number(after)) ? Number(after) * 1000 : 0;
      await this.sleep(Math.max(delay, 500 * 2 ** retry));
    }
  }

  private async get<T extends z.ZodTypeAny>(
    path: string,
    schema: T,
    params: Record<string, string | number> = {},
  ): Promise<z.output<T>> {
    const url = new URL("https://pro-api.coingecko.com/api/v3" + path);
    for (const [key, value] of Object.entries(params))
      url.searchParams.set(key, String(value));
    const key = url.href;
    const now = Date.now();
    for (const [id, entry] of this.cache)
      if (entry.until <= now) this.cache.delete(id);
    const hit = this.cache.get(key);
    if (hit) return (await hit.promise) as z.output<T>;
    const promise = this.load(url).then((json) => schema.parse(json));
    this.cache.set(key, { until: now + this.ttlMs, promise });
    try {
      return await promise;
    } catch (e) {
      if (this.cache.get(key)?.promise === promise) this.cache.delete(key);
      throw e;
    }
  }

  searchPools(query: string, page = 1) {
    return this.get(
      "/onchain/search/pools",
      z.object({ data: z.array(pool) }),
      { network: "solana", query, page },
    );
  }
  caseData(path: string, params: Record<string, string>) {
    const key = "[1-9A-HJ-NP-Za-km-z]{32,44}";
    const allowed =
      path === "/onchain/search/pools"
        ? ["query", "network"]
        : new RegExp("^/onchain/networks/solana/pools/" + key + "$").test(path)
          ? []
          : new RegExp(
                "^/onchain/networks/solana/pools/" + key + "/ohlcv/minute$",
              ).test(path)
            ? ["aggregate", "before_timestamp", "limit", "currency"]
            : new RegExp(
                  "^/onchain/networks/solana/pools/" + key + "/trades/range$",
                ).test(path)
              ? ["from", "to", "cursor"]
              : null;
    if (!allowed || Object.keys(params).some((k) => !allowed.includes(k)))
      throw new Error("Unsupported case query");
    return this.get(path, z.unknown(), params);
  }
  // Pages arrive ranked by 24h volume and liquidity, so the first pages hold the
  // executable depth. `maxPages` bounds a lookup; `truncated` says more pages exist.
  async tokenPools(mint: string, maxPages = Infinity) {
    const pools = new Map<string, Pool>();
    const readPage = (page: number) =>
      this.get(
        network + "tokens/" + addr(mint) + "/pools",
        z.object({ data: z.array(pool) }),
        { page, sort: "h24_volume_usd_liquidity_desc" },
      );
    let page = 1,
      read = 0,
      truncated = false;
    while (true) {
      const count = page === 1 ? 1 : Math.min(3, maxPages - page + 1);
      const pages = await Promise.all(
        Array.from({ length: count }, (_, i) => readPage(page + i)),
      );
      read += count;
      const size = pools.size;
      for (const { data } of pages)
        for (const item of data) pools.set(item.attributes.address, item);
      if (pages.some((p) => p.data.length === 0)) break;
      if (pools.size === size) throw new Error("Repeated token pools page");
      page += pages.length;
      if (page > maxPages) {
        truncated = true;
        break;
      }
    }
    const found = [...pools.values()].filter((p) =>
      [p.relationships.base_token, p.relationships.quote_token].some(
        (r) => r.data.id === "solana_" + mint,
      ),
    );
    return Object.assign(found, { truncated, pagesRead: read });
  }
  // CoinGecko's onchain USD price for one token (used for the USDC/USD rate when
  // the priced token has no USDC pool of its own).
  async tokenPriceUsd(mint: string) {
    const { data } = await this.get(
      "/onchain/simple/networks/solana/token_price/" + addr(mint),
      z.object({
        data: z.object({
          attributes: z.object({ token_prices: z.record(z.string(), field) }),
        }),
      }),
    );
    return data.attributes.token_prices[mint] ?? null;
  }
  async poolInfo(address: string) {
    return (
      await this.get(
        network + "pools/" + addr(address),
        z.object({ data: pool }),
      )
    ).data;
  }
  async tokenInfo(mint: string) {
    const { data } = await this.get(
      network + "tokens/" + addr(mint) + "/info",
      z.object({ data: z.object({ attributes: info }) }),
    );
    if (data.attributes.address !== mint)
      throw new Error("Token metadata address mismatch");
    return data.attributes;
  }
  async ohlcv(
    address: string,
    side: "base" | "quote",
    before: number,
    limit = 60,
    timeframe: "minute" | "hour" = "minute",
  ) {
    const schema = z.object({
      data: z.object({ attributes: z.object({ ohlcv_list: z.array(candle) }) }),
    });
    const r = await this.get(
      network + "pools/" + addr(address) + "/ohlcv/" + timeframe,
      schema,
      {
        currency: "usd",
        aggregate: 1,
        token: side,
        before_timestamp: before,
        limit,
        include_empty_intervals: "true",
      },
    );
    return r.data.attributes.ohlcv_list;
  }

  private async *pages<T extends z.ZodTypeAny>(
    path: string,
    item: T,
    params: Record<string, string | number>,
  ) {
    const schema = z.object({
      data: z.array(z.object({ attributes: item })),
      meta: cursorMeta,
    });
    const seen = new Set<string>();
    let cursor: string | null = null;
    do {
      const page: z.output<typeof schema> = await this.get(
        path,
        schema,
        cursor === null ? params : { ...params, cursor },
      );
      yield page.data.map((row) => row.attributes as z.output<T>);
      cursor = page.meta.next_cursor;
      if (cursor !== null && seen.has(cursor))
        throw new Error("Repeated CoinGecko cursor");
      if (cursor !== null) seen.add(cursor);
    } while (cursor !== null);
  }
  async trades(address: string, from: number, to: number) {
    const result: z.infer<typeof trade>[] = [];
    for await (const rows of this.pages(
      network + "pools/" + addr(address) + "/trades/range",
      trade,
      { from, to, include_anomalous: "true" },
    ))
      result.push(...rows);
    return result;
  }
  async liquidityEvents(address: string, from: number, to: number) {
    const result: z.infer<typeof event>[] = [];
    for await (const rows of this.pages(
      network + "pools/" + addr(address) + "/liquidity_events",
      event,
      {},
    )) {
      for (const row of rows) {
        const time = Date.parse(row.block_timestamp) / 1000;
        if (time < from) return result;
        if (time <= to) result.push(row);
      }
    }
    return result;
  }
}
