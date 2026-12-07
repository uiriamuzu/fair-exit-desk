export const rules = {
  version: 4,
  // Top 100 pools by CoinGecko's 24h volume and liquidity ranking.
  maxPoolPages: 5,
  minAgeHours: 24,
  minScore: 35,
  maxReserveVolume: 100,
  maxAnomalyShare: 0.2,
  maxRemovalShare: 0.25,
  anomalyWindowMinutes: 60,
  twapMinutes: 30,
  minTwapCandles: 5,
  reserveFloorUsd: 0.01,
  settlementMints: [
    "So11111111111111111111111111111111111111112",
    "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  ],
  nominalUsd: [1000, 10000, 100000, 1000000],
  // Sell-plan comparison: the whole lot now, or equal chunks spread over 24 hours.
  plan: { hours: 24, chunks: [4, 12, 24], volatilityCandles: 48, minVolatilityCandles: 12 },
  health: {
    thinning: { pull: 0.1, volumeRatio: 0.5, reserveRatio: 0.85 },
    distressed: { pull: 0.3, volumeRatio: 0.2, reserveRatio: 0.6 },
    dead: { pull: 0.9, volumeRatio: 0.01, reserveRatio: 0.05 },
  },
} as const;
