import { expect, it } from "vitest";
import { devnetInputs } from "./feed";
it("prices a devnet pool in quote atoms and hashes the observed slot", () => {
  const feed = devnetInputs("base", "quote", "pool", 41, 10000n, 20000n);
  expect(feed.spot).toBe(2n << 64n);
  expect(feed.depth).toEqual([101n, 204n, 526n]);
  expect(devnetInputs("base", "quote", "pool", 42, 10000n, 20000n).hash).not.toBe(feed.hash);
});
