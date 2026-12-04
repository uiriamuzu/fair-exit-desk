# Fair-Exit Desk case studies

The top seller is the wallet with the highest recorded USD proceeds from selling the token in the listed pool and window. Loss is the value of its tokens at the pre-event price minus its actual proceeds. A negative loss means the wallet received more than that benchmark.

| Case | Solana pool | Window (UTC) | Pre-event price (USD/token) | Lowest price (USD/token) | Drawdown from pre-event price | Top seller tokens sold | USD received | Loss vs. pre-event value (USD) | Loss (%) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [ANSEM](ansem.json) | `FnzKY6x7entQ1eR3D225dQyT7ybfka4PskBMQhb8L3CC` | 24 Nov 2026 10:00 – 12:00 | 0.02004565 | 0.01362749 | -32.0% | 6,120,458.90 | 121,305.13 | 1,383.47 | 1.1% |
| [WhiteWhale](whitewhale.json) | `4qxSqMh6iEdbdvtMp8r5MK2psAGKNk57PfGeVo2VhczQ` | 19 Jan 2026 18:00 – 20 Jan 2026 06:00 | 0.03843164 | 0.03459056 | -10.0% | 2,221,458.19 | 86,085.29 | -711.01 | -0.8% |
| [BONK](bonk.json) | `5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9` | 6 Jul 2026 06:00 – 7 Jul 2026 18:00 | 0.000004789703 | 0.000004067436 | -15.1% | 18,933,009,025.11 | 82,657.85 | 8,025.64 | 8.9% |

Data: CoinGecko API (GeckoTerminal)

## Caveats

- The loss includes market movement caused by other traders. These figures cannot isolate the seller's own slippage.
- The link between each top-seller wallet and the reported incident remains unverified.
- Most of the drained BONK treasury tokens were sold outside the pool shown here.
- WhiteWhale's saved window includes 00:27 UTC on 20 January 2026, but the recorded trades may miss sells around that time.
