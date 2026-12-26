import assert from "node:assert/strict";
import {
  computeGrahamFairValue,
  computeMarginOfSafety,
  computeStockMetrics,
  enrichStock,
  matchesPreset,
} from "../src/lib/screener-engine.ts";
import type { StockRecord } from "../src/lib/types.ts";

// 1. Validate DSNG exact numbers from Analisa Saham.xlsx
const dsngSample: StockRecord = {
  ticker: "DSNG",
  name: "Dharma Satya Nusantara Tbk",
  sector: "Consumer Non-Cyclicals",
  listingDate: "2013-06-14",
  board: "Utama",
  shares: 10_599_842_400,
  indices: ["KOMPAS100"],
  strategies: ["Greenblatt's Magic Formula"],
  inScalpingWatchlist: false,
  underwriter: null,
  freeFloatPct: null,
  balanceDetail: {
    cash: 331_000_000_000,
    inventory: 1_407_000_000_000,
    currentAssets: 3_141_000_000_000,
    shortTermLiabilities: 3_120_000_000_000,
    longTermLiabilities: 3_981_000_000_000,
    periodLabel: "2022",
  },
  history: [
    {
      year: 2021,
      assets: 13_712_000_000_000,
      liabilities: 6_687_000_000_000,
      equity: 7_025_000_000_000,
      revenue: 7_124_000_000_000,
      netIncome: 822_000_000_000,
      closePrice: 530,
      dividendPerShare: 12.5,
    },
    {
      year: 2022,
      assets: 15_357_000_000_000,
      liabilities: 7_197_000_000_000,
      equity: 8_160_000_000_000,
      revenue: 9_634_000_000_000,
      netIncome: 1_347_000_000_000,
      closePrice: 580,
      dividendPerShare: 20,
    },
  ],
  live: null,
};

const m = computeStockMetrics(dsngSample);
assert.ok(m.bvps && Math.abs(m.bvps - 769.82) < 0.5, `BVPS expected ~769.8, got ${m.bvps}`);
assert.ok(m.eps && Math.abs(m.eps - 127.08) < 0.5, `EPS expected ~127.1, got ${m.eps}`);
assert.ok(m.pbv && Math.abs(m.pbv - 0.75) < 0.02, `PBV expected ~0.75, got ${m.pbv}`);
assert.ok(m.per && Math.abs(m.per - 4.56) < 0.05, `PER expected ~4.56, got ${m.per}`);
assert.ok(m.perxPbv && Math.abs(m.perxPbv - 3.44) < 0.08, `PERxPBV expected ~3.44, got ${m.perxPbv}`);
assert.ok(
  m.grahamFairValue && Math.abs(m.grahamFairValue - 1483.5) < 5,
  `Graham Fair Value expected ~1483.5, got ${m.grahamFairValue}`
);
assert.ok(m.npm && Math.abs(m.npm - 13.98) < 0.1, `NPM expected ~13.98%, got ${m.npm}`);
assert.ok(m.roe && Math.abs(m.roe - 16.51) < 0.1, `ROE expected ~16.51%, got ${m.roe}`);
assert.ok(m.der && Math.abs(m.der - 88.2) < 0.2, `DER expected ~88.2%, got ${m.der}`);
assert.ok(m.cashRatio && Math.abs(m.cashRatio - 10.6) < 0.2, `Cash ratio expected ~10.6%, got ${m.cashRatio}`);
assert.ok(m.quickRatio && Math.abs(m.quickRatio - 55.6) < 0.2, `Quick ratio expected ~55.6%, got ${m.quickRatio}`);
assert.ok(m.currentRatio && Math.abs(m.currentRatio - 100.7) < 0.2, `Current ratio expected ~100.7%, got ${m.currentRatio}`);
assert.equal(m.valuationStatus, "Undervalued");

const enrichedDsng = enrichStock(dsngSample);
assert.equal(matchesPreset(enrichedDsng, "strict-deep-value"), true);
assert.equal(matchesPreset(enrichedDsng, "berani-bertahan"), true);
assert.equal(matchesPreset(enrichedDsng, "graham-undervalued"), true);
assert.equal(matchesPreset(enrichedDsng, "greenblatt"), true);

// 2. Negative EPS should return null Graham Fair Value and Loss / N/A
assert.equal(computeGrahamFairValue(500, -10), null);
assert.equal(computeMarginOfSafety(null, 500), null);

// 3. Scalping volume breakout detection
const breakoutStock: StockRecord = {
  ...dsngSample,
  ticker: "BUMI",
  inScalpingWatchlist: true,
  live: {
    price: 145,
    previousClose: 138,
    change: 7,
    changePercent: 5.07,
    open: 139,
    dayHigh: 148,
    dayLow: 138,
    volume: 350_000_000,
    avgVolume: 120_000_000,
    marketCap: 53_000_000_000_000,
    fiftyTwoWeekHigh: 160,
    fiftyTwoWeekLow: 80,
    trailingPE: 12,
    priceToBook: 1.4,
    epsTrailing: 12,
    bookValue: 103,
    priceToSales: null,
    dividendYield: 0,
    payoutRatio: null,
    roe: 11,
    roa: 5,
    npm: 8,
    der: 45,
    currentRatio: 140,
    quickRatio: 110,
    cashRatio: 40,
    revenueTTM: null,
    netIncomeTTM: null,
    totalCash: null,
    totalDebt: null,
    sparkline: [130, 132, 136, 138, 145],
    syncedAt: new Date().toISOString(),
    source: "yahoo-live",
  },
};

const bm = computeStockMetrics(breakoutStock);
assert.ok(bm.rvol && bm.rvol > 2.9, `Expected RVOL > 2.9, got ${bm.rvol}`);
assert.equal(bm.scalpingTag, "Volume Breakout");
assert.equal(matchesPreset(enrichStock(breakoutStock), "scalping-spike"), true);

console.log("All screener engine assertions passed!");
