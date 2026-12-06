# Fair-Exit Desk

## Project name and one-line pitch

Fair-Exit Desk lets a holder price a large Solana token sale against pool depth, sell through a guarded sealed-bid auction, and verify what bidders actually paid.

## What role does CoinGecko API play?

The Pro API discovers pools by mint, provides the trade and LP-event history for admission, and supplies minute candles for the reference TWAP. We compare reported reserves with volume, check anomalous trades and removals, and surface token authorities and holder concentration. Onchain vaults, ticks and bins determine the executable curve. The desk shows what it excluded and compares an identical token amount with Jupiter. CoinGecko data also powers the three historical case studies. Data: CoinGecko.

## How does your project use Solana?

A keeper posts derived risk bands, depth and input hashes to a reusable Anchor Depth feed. The auction checks the live pool through CPI when the seller creates a lot and when it clears. Bidders escrow test USDC, commit a salted hash, then reveal price and quantity. Successful bids pay the lowest filled price, including partial fills. An out-of-band pool pauses the auction. A settled lot and SPL Memo bind the downloadable certificate to its SHA-256 digest. Judges can run the entire lifecycle on devnet with a disposable wallet.

## API feedback

Searching ANSEM/USDC by symbol exposed lookalikes advertising implausibly large reserves. The project investigation flagged claims above $250 million. These claims are unverified pool metadata. Two lookalike base mints were `GvmPaRxZRRZobbjU41tas3uLXbnB2d98fWEZ54Wa3JJp` and `57mvFBEuVT7nukF9fEesWdu9QndP4QTJDsPBYzFxZVY4`. Joining both token relationships to the requested mint excluded them, while still retaining genuine same-name pairs. The pool-level liquidity-events endpoint can return HTTP 400 for otherwise discoverable markets. An explicit coverage field with a reason would help distinguish missing history from a verified day with no removals.
