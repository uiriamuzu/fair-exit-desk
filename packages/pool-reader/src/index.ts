import { PublicKey, type AccountInfo, type Connection } from "@solana/web3.js";
import {
  unpackAccount,
  unpackMint,
  TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  getTransferFeeConfig,
  getTransferHook,
} from "@solana/spl-token";
import {
  AMM_V4,
  CREATE_CPMM_POOL_PROGRAM,
  CLMM_PROGRAM_ID,
  liquidityStateV4Layout,
  CpmmPoolInfoLayout,
  CpmmConfigInfoLayout,
  PoolInfoLayout,
} from "@raydium-io/raydium-sdk-v2";
import {
  WHIRLPOOL_PROGRAM_ADDRESS,
  getWhirlpoolDecoder,
  WHIRLPOOL_DISCRIMINATOR,
} from "@orca-so/whirlpools-client";
import {
  PUMP_AMM_PROGRAM_ID,
  PUMP_AMM_SDK,
  GLOBAL_CONFIG_PDA,
  PUMP_AMM_FEE_CONFIG_PDA,
  computeFeesBps,
} from "@pump-fun/pump-swap-sdk";
import BN from "bn.js";
import { dlmmId, dlPair, readLadder } from "./ladder";

type Account = AccountInfo<Buffer>;
type Key = PublicKey;
export type Snapshot = {
  address: string;
  program: string;
  kind: "constant-product" | "clmm" | "dlmm";
  slot: number;
  mintA: string;
  mintB: string;
  decimalsA: number;
  decimalsB: number;
  rawA: string;
  rawB: string;
  reserveA: number;
  reserveB: number;
  spotBPerA: number;
  feeIn: number;
  feeOut: number;
  lpMint?: string;
};

function layout(account: Account, rpc: Connection) {
  const { owner, data } = account;
  if (owner.equals(dlmmId)) {
    const pair = dlPair(rpc, data);
    return {
      mintA: pair.tokenXMint,
      mintB: pair.tokenYMint,
      vaultA: pair.reserveX,
      vaultB: pair.reserveY,
      configs: [],
      binSpot: (1 + pair.binStep / 10000) ** pair.activeId,
    };
  }
  if (owner.equals(PUMP_AMM_PROGRAM_ID)) {
    const p = PUMP_AMM_SDK.decodePool(account);
    return {
      mintA: p.baseMint,
      mintB: p.quoteMint,
      vaultA: p.poolBaseTokenAccount,
      vaultB: p.poolQuoteTokenAccount,
      configs: [GLOBAL_CONFIG_PDA, PUMP_AMM_FEE_CONFIG_PDA],
      pump: p,
    };
  }
  if (owner.equals(AMM_V4) && data.length === liquidityStateV4Layout.span) {
    const p = liquidityStateV4Layout.decode(data);
    if (![1, 6].includes(p.status.toNumber()))
      throw new Error("AMM v4 swaps disabled");
    return {
      mintA: p.baseMint,
      mintB: p.quoteMint,
      vaultA: p.baseVault,
      vaultB: p.quoteVault,
      configs: [],
      amm: p,
    };
  }
  if (
    owner.equals(CREATE_CPMM_POOL_PROGRAM) &&
    data.length === CpmmPoolInfoLayout.span
  ) {
    const p = CpmmPoolInfoLayout.decode(data);
    if ((p.status & 4) !== 0) throw new Error("CPMM swaps disabled");
    return {
      mintA: p.mintA,
      mintB: p.mintB,
      vaultA: p.vaultA,
      vaultB: p.vaultB,
      configs: [p.configId],
      cp: p,
    };
  }
  if (owner.equals(CLMM_PROGRAM_ID) && data.length === PoolInfoLayout.span) {
    const p = PoolInfoLayout.decode(data);
    return {
      mintA: p.mintA,
      mintB: p.mintB,
      vaultA: p.vaultA,
      vaultB: p.vaultB,
      configs: [],
      sqrt: p.sqrtPriceX64.toString(),
    };
  }
  if (
    owner.toBase58() === WHIRLPOOL_PROGRAM_ADDRESS &&
    data.subarray(0, 8).equals(WHIRLPOOL_DISCRIMINATOR)
  ) {
    const p = getWhirlpoolDecoder().decode(data);
    return {
      mintA: new PublicKey(p.tokenMintA),
      mintB: new PublicKey(p.tokenMintB),
      vaultA: new PublicKey(p.tokenVaultA),
      vaultB: new PublicKey(p.tokenVaultB),
      configs: [],
      sqrt: p.sqrtPrice.toString(),
    };
  }
  // TODO: Meteora DLMM/DAMM and bonding curves require their own swap models.
  throw new Error("Unsupported pool program or layout: " + owner.toBase58());
}
function keys(p: ReturnType<typeof layout>) {
  return [p.mintA, p.mintB, p.vaultA, p.vaultB, ...p.configs];
}
function tokenProgram(info: Account) {
  if (
    !info.owner.equals(TOKEN_PROGRAM_ID) &&
    !info.owner.equals(TOKEN_2022_PROGRAM_ID)
  )
    throw new Error("Invalid token program");
  return info.owner;
}
export class PoolReader {
  constructor(
    private rpc: Pick<
      Connection,
      | "getAccountInfoAndContext"
      | "getMultipleAccountsInfoAndContext"
      | "getSignaturesForAddress"
    >,
  ) {}
  ladder(s: Snapshot, mint: string) {
    return readLadder(this.rpc as Connection, s, mint);
  }
  async lastLpActivity(mint: string) {
    const [last] = await this.rpc.getSignaturesForAddress(
      new PublicKey(mint),
      { limit: 1 },
      "confirmed",
    );
    return last?.blockTime ?? null;
  }
  async read(address: string, sellMint: string): Promise<Snapshot> {
    const key = new PublicKey(address);
    const first = await this.rpc.getAccountInfoAndContext(key, "confirmed");
    if (!first.value) throw new Error("Pool missing on chain");
    const expected = keys(layout(first.value, this.rpc as Connection));
    const batch = await this.rpc.getMultipleAccountsInfoAndContext(
      [key, ...expected],
      "confirmed",
    );
    const [account, ma, mb, va, vb, ...config] = batch.value;
    if (!account || !ma || !mb || !va || !vb)
      throw new Error("Incomplete pool snapshot");
    const p = layout(account, this.rpc as Connection);
    if (keys(p).some((k, i) => !k.equals(expected[i])))
      throw new Error("Pool changed during discovery");
    if (![p.mintA, p.mintB].some((k) => k.toBase58() === sellMint))
      throw new Error("Onchain mint mismatch");
    const mint = (key: Key, info: Account) => {
      const m = unpackMint(key, info, tokenProgram(info));
      if (getTransferFeeConfig(m) || getTransferHook(m))
        throw new Error("Transfer fee/hook requires a dedicated quote");
      return m;
    };
    const mintA = mint(p.mintA, ma),
      mintB = mint(p.mintB, mb);
    const balance = (key: Key, info: Account, mint: Key) => {
      const v = unpackAccount(key, info, tokenProgram(info));
      if (!v.mint.equals(mint) || v.isFrozen)
        throw new Error("Invalid pool vault");
      return v.amount;
    };
    let a = balance(p.vaultA, va, p.mintA),
      b = balance(p.vaultB, vb, p.mintB);
    let feeIn = 0,
      feeOut = 0;
    if (p.amm) {
      const m = p.amm;
      a -= BigInt(m.baseNeedTakePnl.toString());
      b -= BigInt(m.quoteNeedTakePnl.toString());
      feeIn = m.swapFeeNumerator.toNumber() / m.swapFeeDenominator.toNumber();
    } else if (p.cp) {
      const m = p.cp;
      if (!config[0]?.owner.equals(account.owner))
        throw new Error("CPMM config unavailable");
      const f = CpmmConfigInfoLayout.decode(config[0].data);
      a -= BigInt(
        m.protocolFeesMintA
          .add(m.fundFeesMintA)
          .add(m.creatorFeesMintA)
          .toString(),
      );
      b -= BigInt(
        m.protocolFeesMintB
          .add(m.fundFeesMintB)
          .add(m.creatorFeesMintB)
          .toString(),
      );
      feeIn = f.tradeFeeRate.toNumber() / 1e6;
      if (m.enableCreatorFee) {
        const saleA = sellMint === p.mintA.toBase58();
        const creator = f.creatorFeeRate.toNumber() / 1e6;
        if (m.feeOn === 0 || (saleA ? m.feeOn === 1 : m.feeOn === 2))
          feeIn += creator;
        else feeOut = creator;
      }
    } else if (p.pump) {
      const m = p.pump;
      if (!config[0] || !config[1])
        throw new Error("PumpSwap fee configuration unavailable");
      const realQuote =
        b - BigInt(m.protocolFees.add(m.creatorFees).toString());
      b += BigInt(m.virtualQuoteReserves.toString());
      if (b > realQuote)
        throw new Error("Virtual quote reserve requires a capped curve");
      const f = computeFeesBps({
        globalConfig: PUMP_AMM_SDK.decodeGlobalConfig(config[0]),
        feeConfig: PUMP_AMM_SDK.decodeFeeConfig(config[1]),
        creator: m.creator,
        baseMint: p.mintA,
        quoteMint: p.mintB,
        isMayhemMode: m.isMayhemMode,
        creatorFeeBps: m.creatorFeeBps,
        baseMintSupply: new BN(mintA.supply.toString()),
        baseReserve: new BN(a.toString()),
        quoteReserve: new BN(b.toString()),
      });
      const rate =
        (f.lpFeeBps.toNumber() +
          f.protocolFeeBps.toNumber() +
          (m.coinCreator.equals(PublicKey.default)
            ? 0
            : f.creatorFeeBps.toNumber())) /
        10000;
      if (sellMint === p.mintA.toBase58()) feeOut = rate;
      else feeIn = rate / (1 + rate);
    }
    if (a <= 0n || b <= 0n) throw new Error("Empty effective reserves");
    const reserveA = Number(a) / 10 ** mintA.decimals,
      reserveB = Number(b) / 10 ** mintB.decimals;
    const spotBPerA = p.sqrt
      ? (Number(p.sqrt) / 2 ** 64) ** 2 *
        10 ** (mintA.decimals - mintB.decimals)
      : reserveB / reserveA;
    return {
      address,
      program: account.owner.toBase58(),
      kind:
        p.binSpot !== undefined ? "dlmm" : p.sqrt ? "clmm" : "constant-product",
      slot: batch.context.slot,
      mintA: p.mintA.toBase58(),
      mintB: p.mintB.toBase58(),
      decimalsA: mintA.decimals,
      decimalsB: mintB.decimals,
      rawA: String(a),
      rawB: String(b),
      reserveA,
      reserveB,
      spotBPerA:
        p.binSpot !== undefined
          ? p.binSpot * 10 ** (mintA.decimals - mintB.decimals)
          : spotBPerA,
      feeIn,
      feeOut,
      lpMint: (p.amm?.lpMint ?? p.cp?.mintLp ?? p.pump?.lpMint)?.toBase58(),
    };
  }
}
