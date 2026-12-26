import type {
  ComputedMetrics,
  EnrichedStock,
  ScreenerFilters,
  ScreenerPresetId,
  StockRecord,
} from "./types";

export interface PresetDefinition {
  id: ScreenerPresetId;
  label: string;
  shortDesc: string;
  badgeColor: string;
  sourceNote: string;
}

export const SCREENER_PRESETS: PresetDefinition[] = [
  {
    id: "all",
    label: "Semua Emiten",
    shortDesc: "Seluruh emiten IDX dalam database",
    badgeColor: "slate",
    sourceNote: "Daftar Saham IDX",
  },
  {
    id: "strict-deep-value",
    label: "Strict Deep Value",
    shortDesc: "PBV < 1, PER < 10x, DER < 100%, ROE > 10%, ROA > 10%",
    badgeColor: "emerald",
    sourceNote: "Catatan PBVR Anda",
  },
  {
    id: "berani-bertahan",
    label: "Berani Bertahan",
    shortDesc: "PER < 8x, PBV < 1.5, DER < 100%, rutin bagi dividen",
    badgeColor: "teal",
    sourceNote: "Checklist Value Hold Anda",
  },
  {
    id: "graham-undervalued",
    label: "Graham Undervalued",
    shortDesc: "PER × PBV < 22.5 & Margin of Safety >= 20%",
    badgeColor: "cyan",
    sourceNote: "Rumus Analisa Saham.xlsx",
  },
  {
    id: "dividend-income",
    label: "Dividend Hunter",
    shortDesc: "Div. Yield >= 4%, DPR 10%–70%, PER > 0",
    badgeColor: "amber",
    sourceNote: "Strategi Dividen Anda",
  },
  {
    id: "buffettology",
    label: "Buffettology Growth",
    shortDesc: "Watchlist Buffettology Sustainable Growth + ROE >= 15%",
    badgeColor: "violet",
    sourceNote: "Buffettology Sustainable Growth.txt",
  },
  {
    id: "greenblatt",
    label: "Greenblatt Magic Formula",
    shortDesc: "Daftar emiten Magic Formula (high ROE + low PER)",
    badgeColor: "indigo",
    sourceNote: "Buffettology Sustainable Growth.txt",
  },
  {
    id: "tiny-titans",
    label: "Tiny Titans",
    shortDesc: "Daftar emiten Tiny Titans small-cap value",
    badgeColor: "pink",
    sourceNote: "Buffettology Sustainable Growth.txt",
  },
  {
    id: "value-momentum",
    label: "Value & Price Momentum",
    shortDesc: "Daftar Value Momentum + Price Momentum",
    badgeColor: "orange",
    sourceNote: "Buffettology Sustainable Growth.txt",
  },
];

export const DEFAULT_FILTERS: ScreenerFilters = {
  preset: "all",
  search: "",
  sector: "ALL",
  board: "ALL",
  index: "ALL",
  onlyLive: false,
  onlyWithFundamentals: false,
  maxPbv: null,
  maxPer: null,
  minPer: null,
  maxDer: null,
  minRoe: null,
  minRoa: null,
  minNpm: null,
  minDivYield: null,
  maxPerxPbv: null,
  minMos: null,
  minRvol: null,
  maxPrice: null,
  minPrice: null,
  maxFreeFloat: null,
  underwriter: "",
};

function isFiniteNum(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function safeDiv(a: number | null | undefined, b: number | null | undefined): number | null {
  if (!isFiniteNum(a) || !isFiniteNum(b) || b === 0) return null;
  return a / b;
}

/**
 * Compute Benjamin Graham Fair Value: sqrt(22.5 * BVPS * EPS)
 * Matches cell B23 in Analisa Saham.xlsx: =SQRT(22.5*B13*B16)
 */
export function computeGrahamFairValue(
  bvps: number | null,
  eps: number | null
): number | null {
  if (!isFiniteNum(bvps) || !isFiniteNum(eps) || bvps <= 0 || eps <= 0) {
    return null;
  }
  return Math.sqrt(22.5 * bvps * eps);
}

/**
 * Margin of Safety (%) = (FairValue - Price) / FairValue * 100
 * Positive means trading below fair value (discount).
 */
export function computeMarginOfSafety(
  fairValue: number | null,
  price: number | null
): number | null {
  if (!isFiniteNum(fairValue) || !isFiniteNum(price) || fairValue <= 0 || price <= 0) {
    return null;
  }
  return ((fairValue - price) / fairValue) * 100;
}

/**
 * Calculate all fundamental, valuation, liquidity, dividend, and scalping metrics
 * for a StockRecord by combining live Yahoo Finance snapshot with historical Excel data.
 */
export function computeStockMetrics(stock: StockRecord): ComputedMetrics {
  const live = stock.live;
  const sortedHist = [...(stock.history || [])].sort((a, b) => a.year - b.year);

  const latestWithFin = [...sortedHist]
    .reverse()
    .find(
      (h) =>
        isFiniteNum(h.equity) ||
        isFiniteNum(h.revenue) ||
        isFiniteNum(h.netIncome) ||
        isFiniteNum(h.assets)
    );

  const latestWithPrice = [...sortedHist]
    .reverse()
    .find((h) => isFiniteNum(h.closePrice) && h.closePrice > 0);

  const latestWithDiv = [...sortedHist]
    .reverse()
    .find((h) => isFiniteNum(h.dividendPerShare) && h.dividendPerShare > 0);

  const price = isFiniteNum(live?.price) && live.price > 0
    ? live.price
    : latestWithPrice?.closePrice ?? null;

  const shares = isFiniteNum(stock.shares) && stock.shares > 0 ? stock.shares : null;
  const marketCap =
    isFiniteNum(live?.marketCap) && live.marketCap > 0
      ? live.marketCap
      : isFiniteNum(price) && isFiniteNum(shares)
      ? price * shares
      : null;

  // Book Value Per Share (BVPS)
  const histBvps =
    latestWithFin && isFiniteNum(latestWithFin.equity) && isFiniteNum(shares)
      ? latestWithFin.equity / shares
      : null;
  const bvps = isFiniteNum(live?.bookValue) ? live.bookValue : histBvps;

  // EPS
  const histEps =
    latestWithFin && isFiniteNum(latestWithFin.netIncome) && isFiniteNum(shares)
      ? latestWithFin.netIncome / shares
      : null;
  const eps = isFiniteNum(live?.epsTrailing) ? live.epsTrailing : histEps;

  // PBV
  const pbv = isFiniteNum(live?.priceToBook)
    ? live.priceToBook
    : isFiniteNum(price) && isFiniteNum(bvps) && bvps > 0
    ? price / bvps
    : null;

  // PER
  const per = isFiniteNum(live?.trailingPE)
    ? live.trailingPE
    : isFiniteNum(price) && isFiniteNum(eps) && eps !== 0
    ? price / eps
    : null;

  const perxPbv =
    isFiniteNum(per) && isFiniteNum(pbv) && per > 0 && pbv > 0 ? per * pbv : null;

  // PSR (Price to Sales)
  const revenue = isFiniteNum(live?.revenueTTM)
    ? live.revenueTTM
    : latestWithFin?.revenue ?? null;
  const psr = isFiniteNum(live?.priceToSales)
    ? live.priceToSales
    : isFiniteNum(marketCap) && isFiniteNum(revenue) && revenue > 0
    ? marketCap / revenue
    : null;

  // Profitability
  const netIncome = isFiniteNum(live?.netIncomeTTM)
    ? live.netIncomeTTM
    : latestWithFin?.netIncome ?? null;

  const npm = isFiniteNum(live?.npm)
    ? live.npm
    : isFiniteNum(netIncome) && isFiniteNum(revenue) && revenue > 0
    ? (netIncome / revenue) * 100
    : null;

  const roe = isFiniteNum(live?.roe)
    ? live.roe
    : isFiniteNum(netIncome) &&
      latestWithFin &&
      isFiniteNum(latestWithFin.equity) &&
      latestWithFin.equity > 0
    ? (netIncome / latestWithFin.equity) * 100
    : null;

  const roa = isFiniteNum(live?.roa)
    ? live.roa
    : isFiniteNum(netIncome) &&
      latestWithFin &&
      isFiniteNum(latestWithFin.assets) &&
      latestWithFin.assets > 0
    ? (netIncome / latestWithFin.assets) * 100
    : null;

  const der = isFiniteNum(live?.der)
    ? live.der
    : latestWithFin &&
      isFiniteNum(latestWithFin.liabilities) &&
      isFiniteNum(latestWithFin.equity) &&
      latestWithFin.equity > 0
    ? (latestWithFin.liabilities / latestWithFin.equity) * 100
    : null;

  // Liquidity & Solvency (from Analisa Saham.xlsx "Kas & Hutang" or Live)
  const bd = stock.balanceDetail;
  const cashRatio = isFiniteNum(live?.cashRatio)
    ? live.cashRatio
    : bd && isFiniteNum(bd.cash) && isFiniteNum(bd.shortTermLiabilities) && bd.shortTermLiabilities > 0
    ? (bd.cash / bd.shortTermLiabilities) * 100
    : null;

  const quickRatio = isFiniteNum(live?.quickRatio)
    ? live.quickRatio
    : bd &&
      isFiniteNum(bd.currentAssets) &&
      isFiniteNum(bd.shortTermLiabilities) &&
      bd.shortTermLiabilities > 0
    ? ((bd.currentAssets - (bd.inventory ?? 0)) / bd.shortTermLiabilities) * 100
    : null;

  const currentRatio = isFiniteNum(live?.currentRatio)
    ? live.currentRatio
    : bd &&
      isFiniteNum(bd.currentAssets) &&
      isFiniteNum(bd.shortTermLiabilities) &&
      bd.shortTermLiabilities > 0
    ? (bd.currentAssets / bd.shortTermLiabilities) * 100
    : null;

  const ltDebtToEquity =
    bd &&
    isFiniteNum(bd.longTermLiabilities) &&
    latestWithFin &&
    isFiniteNum(latestWithFin.equity) &&
    latestWithFin.equity > 0
      ? (bd.longTermLiabilities / latestWithFin.equity) * 100
      : null;

  // Dividends
  const dividendPerShare = latestWithDiv?.dividendPerShare ?? null;
  const dividendYield = isFiniteNum(live?.dividendYield)
    ? live.dividendYield
    : isFiniteNum(dividendPerShare) && isFiniteNum(price) && price > 0
    ? (dividendPerShare / price) * 100
    : null;

  const dpr = isFiniteNum(live?.payoutRatio)
    ? live.payoutRatio
    : isFiniteNum(dividendPerShare) && isFiniteNum(eps) && eps > 0
    ? (dividendPerShare / eps) * 100
    : null;

  const dividendStreakYears = sortedHist.filter(
    (h) => isFiniteNum(h.dividendPerShare) && h.dividendPerShare > 0
  ).length;

  // Growth metrics (from history)
  const revPoints = sortedHist.filter((h) => isFiniteNum(h.revenue) && h.revenue > 0);
  let revenueCagrPct: number | null = null;
  if (revPoints.length >= 2) {
    const first = revPoints[0];
    const last = revPoints[revPoints.length - 1];
    const yearsDiff = last.year - first.year;
    if (yearsDiff > 0 && first.revenue! > 0 && last.revenue! > 0) {
      revenueCagrPct = (Math.pow(last.revenue! / first.revenue!, 1 / yearsDiff) - 1) * 100;
    }
  }

  const niPoints = sortedHist.filter((h) => isFiniteNum(h.netIncome));
  let netIncomeGrowthYoYPct: number | null = null;
  if (niPoints.length >= 2) {
    const prev = niPoints[niPoints.length - 2];
    const curr = niPoints[niPoints.length - 1];
    if (isFiniteNum(prev.netIncome) && prev.netIncome > 0 && isFiniteNum(curr.netIncome)) {
      netIncomeGrowthYoYPct = ((curr.netIncome - prev.netIncome) / prev.netIncome) * 100;
    }
  }

  // Fair value & MoS
  const grahamFairValue = computeGrahamFairValue(bvps, eps);
  const marginOfSafetyPct = computeMarginOfSafety(grahamFairValue, price);

  // Scalping metrics
  const volume = isFiniteNum(live?.volume) ? live.volume : null;
  const avgVolume = isFiniteNum(live?.avgVolume) && live.avgVolume > 0 ? live.avgVolume : null;
  const rvol = safeDiv(volume, avgVolume);
  const intradayRangePct =
    isFiniteNum(live?.dayHigh) && isFiniteNum(live?.dayLow) && live.dayLow > 0
      ? ((live.dayHigh - live.dayLow) / live.dayLow) * 100
      : null;
  const distanceFrom52WHighPct =
    isFiniteNum(price) && isFiniteNum(live?.fiftyTwoWeekHigh) && live.fiftyTwoWeekHigh > 0
      ? ((price - live.fiftyTwoWeekHigh) / live.fiftyTwoWeekHigh) * 100
      : null;
  const valueTradedIdr =
    isFiniteNum(price) && isFiniteNum(volume) ? price * volume : null;

  // Fundamental checklist rules matching user's criteria
  const passedRules: string[] = [];
  const failedRules: string[] = [];
  let score = 0;
  let maxScore = 0;

  const checkRule = (
    name: string,
    weight: number,
    hasData: boolean,
    condition: boolean
  ) => {
    if (!hasData) return;
    maxScore += weight;
    if (condition) {
      score += weight;
      passedRules.push(name);
    } else {
      failedRules.push(name);
    }
  };

  checkRule("PBV < 1.0x", 15, isFiniteNum(pbv), pbv! > 0 && pbv! < 1.0);
  checkRule("PER < 10x (Positif)", 15, isFiniteNum(per), per! > 0 && per! < 10);
  checkRule("PER × PBV < 22.5", 15, isFiniteNum(perxPbv), perxPbv! < 22.5);
  checkRule("ROE >= 10%", 15, isFiniteNum(roe), roe! >= 10);
  checkRule("ROA >= 6%", 10, isFiniteNum(roa), roa! >= 6);
  checkRule("NPM >= 10%", 10, isFiniteNum(npm), npm! >= 10);
  checkRule("DER < 100%", 10, isFiniteNum(der), der! >= 0 && der! < 100);
  checkRule(
    "Rutin Dividen / Yield >= 3%",
    10,
    isFiniteNum(dividendYield) || dividendStreakYears > 0,
    (isFiniteNum(dividendYield) && dividendYield >= 3) || dividendStreakYears >= 3
  );

  // Require a minimum weight denominator (60) so stocks with only 1 ratio (e.g. seed PER only)
  // don't falsely receive a 100/100 fundamental health score.
  const healthScore =
    maxScore > 0 ? Math.round((score / Math.max(maxScore, 60)) * 100) : 0;

  let valuationStatus: ComputedMetrics["valuationStatus"] = "Loss / N/A";
  if (isFiniteNum(eps) && eps <= 0) {
    valuationStatus = "Loss / N/A";
  } else if (
    (isFiniteNum(marginOfSafetyPct) && marginOfSafetyPct >= 20) ||
    (isFiniteNum(perxPbv) && perxPbv < 15)
  ) {
    valuationStatus = "Undervalued";
  } else if (
    (isFiniteNum(marginOfSafetyPct) && marginOfSafetyPct >= -15) ||
    (isFiniteNum(perxPbv) && perxPbv <= 28)
  ) {
    valuationStatus = "Fair";
  } else if (isFiniteNum(per) && per > 0) {
    valuationStatus = "Overvalued";
  }

  let scalpingTag: ComputedMetrics["scalpingTag"] = "Watch";
  const chgPct = live?.changePercent ?? null;
  if (isFiniteNum(rvol) && rvol >= 1.8 && isFiniteNum(chgPct) && chgPct >= 1.5) {
    scalpingTag = "Volume Breakout";
  } else if (isFiniteNum(rvol) && rvol >= 1.3 && isFiniteNum(valueTradedIdr) && valueTradedIdr >= 5_000_000_000) {
    scalpingTag = "Momentum Aktif";
  } else if (
    isFiniteNum(marketCap) &&
    marketCap <= 5_000_000_000_000 &&
    isFiniteNum(volume) &&
    volume >= 10_000_000
  ) {
    scalpingTag = "Small-Cap Liquid";
  } else if (isFiniteNum(volume) && volume < 500_000) {
    scalpingTag = "Sepi";
  }

  return {
    price,
    change: live?.change ?? null,
    changePercent: live?.changePercent ?? null,
    marketCap,
    bvps,
    eps,
    pbv,
    per,
    perxPbv,
    psr,
    grahamFairValue,
    marginOfSafetyPct,
    npm,
    roe,
    roa,
    der,
    cashRatio,
    quickRatio,
    currentRatio,
    ltDebtToEquity,
    dividendPerShare,
    dividendYield,
    dpr,
    dividendStreakYears,
    revenueCagrPct,
    netIncomeGrowthYoYPct,
    volume,
    avgVolume,
    rvol,
    intradayRangePct,
    distanceFrom52WHighPct,
    valueTradedIdr,
    healthScore,
    valuationStatus,
    scalpingTag,
    passedRules,
    failedRules,
    dataFreshness: live?.source === "yahoo-live" ? "live" : "excel",
    syncedAt: live?.syncedAt ?? null,
  };
}

export function enrichStock(stock: StockRecord): EnrichedStock {
  return {
    ...stock,
    metrics: computeStockMetrics(stock),
  };
}

export function matchesPreset(stock: EnrichedStock, preset: ScreenerPresetId): boolean {
  const m = stock.metrics;
  switch (preset) {
    case "all":
      return true;
    case "strict-deep-value":
      return (
        isFiniteNum(m.pbv) &&
        m.pbv > 0 &&
        m.pbv < 1.0 &&
        isFiniteNum(m.per) &&
        m.per > 0 &&
        m.per < 10 &&
        (m.der === null || m.der < 100) &&
        isFiniteNum(m.roe) &&
        m.roe >= 10 &&
        (m.roa === null || m.roa >= 6)
      );
    case "berani-bertahan":
      return (
        isFiniteNum(m.per) &&
        m.per > 0 &&
        m.per < 8 &&
        isFiniteNum(m.pbv) &&
        m.pbv > 0 &&
        m.pbv < 1.5 &&
        (m.der === null || m.der < 100) &&
        ((isFiniteNum(m.dividendYield) && m.dividendYield > 0) || m.dividendStreakYears >= 2)
      );
    case "graham-undervalued":
      return (
        isFiniteNum(m.perxPbv) &&
        m.perxPbv > 0 &&
        m.perxPbv < 22.5 &&
        isFiniteNum(m.marginOfSafetyPct) &&
        m.marginOfSafetyPct >= 20
      );
    case "dividend-income":
      return (
        isFiniteNum(m.dividendYield) &&
        m.dividendYield >= 4 &&
        isFiniteNum(m.per) &&
        m.per > 0 &&
        (m.dpr === null || (m.dpr >= 10 && m.dpr <= 85))
      );
    case "buffettology":
      return (
        stock.strategies.includes("Buffettology Sustainable Growth") ||
        (isFiniteNum(m.roe) && m.roe >= 15 && isFiniteNum(m.npm) && m.npm >= 12 && (m.der === null || m.der < 80))
      );
    case "greenblatt":
      return (
        stock.strategies.includes("Greenblatt's Magic Formula") ||
        (isFiniteNum(m.roe) && m.roe >= 15 && isFiniteNum(m.per) && m.per > 0 && m.per < 12)
      );
    case "tiny-titans":
      return stock.strategies.includes("Tiny Titans");
    case "value-momentum":
      return (
        stock.strategies.includes("Value Momentum") ||
        stock.strategies.includes("Price Momentum")
      );
    case "scalping-spike":
      return (
        isFiniteNum(m.rvol) &&
        m.rvol >= 1.5 &&
        isFiniteNum(m.volume) &&
        m.volume >= 1_000_000
      );
    default:
      return true;
  }
}

export function filterStocks(
  stocks: EnrichedStock[],
  filters: ScreenerFilters
): EnrichedStock[] {
  const q = filters.search.trim().toLowerCase();
  const uw = filters.underwriter.trim().toLowerCase();

  return stocks.filter((stock) => {
    const m = stock.metrics;

    if (!matchesPreset(stock, filters.preset)) return false;

    if (q) {
      const hay = `${stock.ticker} ${stock.name} ${stock.sector} ${stock.underwriter ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (filters.sector !== "ALL" && stock.sector !== filters.sector) return false;
    if (filters.board !== "ALL" && stock.board !== filters.board) return false;
    if (filters.index !== "ALL" && !stock.indices.includes(filters.index)) return false;

    if (filters.onlyLive && m.dataFreshness !== "live") return false;
    if (
      filters.onlyWithFundamentals &&
      !isFiniteNum(m.pbv) &&
      !isFiniteNum(m.per) &&
      !isFiniteNum(m.roe)
    ) {
      return false;
    }

    if (isFiniteNum(filters.maxPbv) && (!isFiniteNum(m.pbv) || m.pbv <= 0 || m.pbv > filters.maxPbv)) {
      return false;
    }
    if (isFiniteNum(filters.maxPer) && (!isFiniteNum(m.per) || m.per <= 0 || m.per > filters.maxPer)) {
      return false;
    }
    if (isFiniteNum(filters.minPer) && (!isFiniteNum(m.per) || m.per < filters.minPer)) {
      return false;
    }
    if (isFiniteNum(filters.maxDer) && (!isFiniteNum(m.der) || m.der > filters.maxDer)) {
      return false;
    }
    if (isFiniteNum(filters.minRoe) && (!isFiniteNum(m.roe) || m.roe < filters.minRoe)) {
      return false;
    }
    if (isFiniteNum(filters.minRoa) && (!isFiniteNum(m.roa) || m.roa < filters.minRoa)) {
      return false;
    }
    if (isFiniteNum(filters.minNpm) && (!isFiniteNum(m.npm) || m.npm < filters.minNpm)) {
      return false;
    }
    if (isFiniteNum(filters.minDivYield) && (!isFiniteNum(m.dividendYield) || m.dividendYield < filters.minDivYield)) {
      return false;
    }
    if (isFiniteNum(filters.maxPerxPbv) && (!isFiniteNum(m.perxPbv) || m.perxPbv > filters.maxPerxPbv)) {
      return false;
    }
    if (isFiniteNum(filters.minMos) && (!isFiniteNum(m.marginOfSafetyPct) || m.marginOfSafetyPct < filters.minMos)) {
      return false;
    }
    if (isFiniteNum(filters.minRvol) && (!isFiniteNum(m.rvol) || m.rvol < filters.minRvol)) {
      return false;
    }
    if (isFiniteNum(filters.minPrice) && (!isFiniteNum(m.price) || m.price < filters.minPrice)) {
      return false;
    }
    if (isFiniteNum(filters.maxPrice) && (!isFiniteNum(m.price) || m.price > filters.maxPrice)) {
      return false;
    }
    if (
      isFiniteNum(filters.maxFreeFloat) &&
      (!isFiniteNum(stock.freeFloatPct) || stock.freeFloatPct > filters.maxFreeFloat)
    ) {
      return false;
    }
    if (uw && !(stock.underwriter ?? "").toLowerCase().includes(uw)) {
      return false;
    }

    return true;
  });
}

export function formatIdrCompact(val: number | null | undefined): string {
  if (!isFiniteNum(val)) return "—";
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1e12) return `${sign}Rp ${(abs / 1e12).toFixed(2)} T`;
  if (abs >= 1e9) return `${sign}Rp ${(abs / 1e9).toFixed(1)} M`;
  if (abs >= 1e6) return `${sign}Rp ${(abs / 1e6).toFixed(1)} Jt`;
  return `${sign}Rp ${Math.round(abs).toLocaleString("id-ID")}`;
}

export function formatNumberCompact(val: number | null | undefined): string {
  if (!isFiniteNum(val)) return "—";
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${Math.round(abs).toLocaleString("id-ID")}`;
}
