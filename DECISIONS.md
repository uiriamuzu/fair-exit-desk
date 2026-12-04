# Decisions

- Use the build spec supplied in chat because the repository had no root BUILD_SPEC.md at the start.
- Use the Solana mint on either side of each trading pair as its identity. Pool names and ticker searches are for discovery only.
- Count complete one-minute closes over 30 minutes for the reference. Accept a last candle up to five minutes old to accommodate the API's publication delay.
- Route to SOL, USDC and USDT. Other quote assets need a second executable leg before their proceeds can support a USD reserve.
- Exclude CLMM reserves from constant-product execution because swaps can cross initialized ticks.
- Mark unavailable liquidity history explicitly. For a constant-product LP mint, an indexed last transaction older than 24 hours establishes that no LP tokens were minted or burned in the window.
- Estimate reserve trend from observed net liquidity flows until archived reserve snapshots are available. Publish health coverage and return missing health when inputs are insufficient.
- Read each pool state, vaults, mint accounts and fee config together at one confirmed slot. Preserve per-pool slots and exact integer reserve strings in the audit input.
