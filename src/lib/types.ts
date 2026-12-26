export interface YearlyFinancial {
  year: number;
  assets: number | null;
  liabilities: number | null;
  equity: number | null;
  revenue: number | null;
  netIncome: number | null;
  closePrice: number | null;
  dividendPerShare: number | null;
}

export interface BalanceSheetDetail {
  cash: number | null;
  inventory: number | null;
  currentAssets: number | null;
  shortTermLiabilities: number | null;
  longTermLiabilities: number | null;
  periodLabel?: string | null;
}

export interface LiveQuoteSnapshot {
  price: number | null;
  previousClose: number | null;
  change: number | null;
  changePercent: number | null;
  open: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  volume: number | null;
  avgVolume: number | null;
  marketCap: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  trailingPE: number | null;
  priceToBook: number | null;
  epsTrailing: number | null;
  bookValue: number | null;
  priceToSales: number | null;
  dividendYield: number | null; // percentage, e.g. 4.5 for 4.5%
  payoutRatio: number | null; // percentage, e.g. 45 for 45%
  roe: number | null; // percentage
  roa: number | null; // percentage
  npm: number | null; // percentage
  der: number | null; // percentage (total liabilities / equity * 100)
  currentRatio: number | null; // percentage (e.g. 150%)
  quickRatio: number | null; // percentage
  cashRatio: number | null; // percentage
  revenueTTM: number | null;
  netIncomeTTM: number | null;
  totalCash: number | null;
  totalDebt: number | null;
  sparkline: number[]; // recent closes for trend chart
  historyDates?: string[];
  syncedAt: string;
  source: "yahoo-live" | "excel-seed";
}

export interface StockRecord {
  ticker: string; // e.g. "BBCA"
  name: string;
  sector: string;
  listingDate: string | null;
  board: string; // Utama, Pengembangan, Akselerasi, Pemantauan Khusus
  shares: number | null;
  indices: string[]; // e.g. ["IDX30", "LQ45", "IDX80", "KOMPAS100"]
  strategies: string[]; // from Buffettology / Greenblatt / etc.
  inScalpingWatchlist: boolean;
  underwriter: string | null; // e.g. "YP, CC"
  freeFloatPct: number | null; // % Masyarakat
  balanceDetail: BalanceSheetDetail | null;
  history: YearlyFinancial[];
  live: LiveQuoteSnapshot | null;
}

export interface ComputedMetrics {
  price: number | null;
  change: number | null;
  changePercent: number | null;
  marketCap: number | null;
  bvps: number | null;
  eps: number | null;
  pbv: number | null;
  per: number | null;
  perxPbv: number | null;
  psr: number | null;
  grahamFairValue: number | null;
  marginOfSafetyPct: number | null;
  npm: number | null; // %
  roe: number | null; // %
  roa: number | null; // %
  der: number | null; // %
  cashRatio: number | null; // %
  quickRatio: number | null; // %
  currentRatio: number | null; // %
  ltDebtToEquity: number | null; // %
  dividendPerShare: number | null;
  dividendYield: number | null; // %
  dpr: number | null; // %
  dividendStreakYears: number;
  revenueCagrPct: number | null;
  netIncomeGrowthYoYPct: number | null;
  // Scalping metrics
  volume: number | null;
  avgVolume: number | null;
  rvol: number | null; // Volume / AvgVolume
  intradayRangePct: number | null;
  distanceFrom52WHighPct: number | null;
  valueTradedIdr: number | null; // price * volume
  // Scoring
  healthScore: number; // 0 - 100
  valuationStatus: "Undervalued" | "Fair" | "Overvalued" | "Loss / N/A";
  scalpingTag: "Volume Breakout" | "Momentum Aktif" | "Small-Cap Liquid" | "Watch" | "Sepi";
  passedRules: string[];
  failedRules: string[];
  dataFreshness: "live" | "excel";
  syncedAt: string | null;
}

export interface EnrichedStock extends StockRecord {
  metrics: ComputedMetrics;
}

export type ScreenerPresetId =
  | "all"
  | "strict-deep-value"
  | "berani-bertahan"
  | "graham-undervalued"
  | "dividend-income"
  | "buffettology"
  | "greenblatt"
  | "tiny-titans"
  | "value-momentum"
  | "price-momentum"
  | "scalping-spike";

export interface ScreenerFilters {
  preset: ScreenerPresetId;
  search: string;
  sector: string;
  board: string;
  index: string;
  onlyLive: boolean;
  onlyWithFundamentals: boolean;
  maxPbv: number | null;
  maxPer: number | null;
  minPer: number | null;
  maxDer: number | null;
  minRoe: number | null;
  minRoa: number | null;
  minNpm: number | null;
  minDivYield: number | null;
  maxPerxPbv: number | null;
  minMos: number | null;
  minRvol: number | null;
  maxPrice: number | null;
  minPrice: number | null;
  maxFreeFloat: number | null;
  underwriter: string;
}

export interface UserState {
  customWatchlist: string[];
  scalpingWatchlist: string[];
  notes: Record<string, string>;
}

export interface DatabasePayload {
  generatedAt: string;
  sourceFolder: string;
  totalTickers: number;
  liveSyncedCount: number;
  withFinancialHistoryCount: number;
  scalpingWatchlistCount: number;
  sectors: string[];
  boards: string[];
  indices: string[];
  stocks: StockRecord[];
}
