import { expect, it, vi } from "vitest";
import { PublicKey } from "@solana/web3.js";
import { PoolReader } from "./index";
it("rejects an RPC account owned by an unsupported program before decoding vaults", async () => {
  const rpc = {
    getAccountInfoAndContext: vi
      .fn()
      .mockResolvedValue({
        value: { owner: PublicKey.default, data: Buffer.alloc(300) },
        context: { slot: 40 },
      }),
    getMultipleAccountsInfoAndContext: vi.fn(),
    getSignaturesForAddress: vi.fn(),
  };
  await expect(
    new PoolReader(rpc).read(PublicKey.default.toBase58(), "mint"),
  ).rejects.toThrow("Unsupported pool program");
  expect(rpc.getMultipleAccountsInfoAndContext).not.toHaveBeenCalled();
});
