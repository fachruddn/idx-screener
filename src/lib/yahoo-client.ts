import type { LiveQuoteSnapshot } from "./types";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

interface AuthCache {
  cookie: string;
  crumb: string;
  fetchedAt: number;
}

let authCache: AuthCache | null = null;
const AUTH_TTL_MS = 25 * 60 * 1000;

let usdIdrCache: { rate: number; fetchedAt: number } | null = null;

async function getUsdIdrRate(): Promise<number> {
  if (usdIdrCache && Date.now() - usdIdrCache.fetchedAt < AUTH_TTL_MS) {
    return usdIdrCache.rate;
  }
  try {
    const res = await fetch(
      "https://query1.finance.yahoo.com/v8/finance/chart/USDIDR=X?range=5d&interval=1d",
      { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) }
    );
    if (res.ok) {
      const j = await res.json();
      const p = j?.chart?.result?.[0]?.meta?.regularMarketPrice;
      if (typeof p === "number" && Number.isFinite(p) && p > 10000 && p < 30000) {
        usdIdrCache = { rate: p, fetchedAt: Date.now() };
        return p;
      }
    }
  } catch {
    // fallback below
  }
  return 16200;
}

async function getYahooAuth(forceRefresh = false): Promise<AuthCache | null> {
  if (!forceRefresh && authCache && Date.now() - authCache.fetchedAt < AUTH_TTL_MS) {
    return authCache;
  }
  try {
    const cRes = await fetch("https://fc.yahoo.com", {
      headers: { "User-Agent": UA },
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    const setCookie = cRes.headers.get("set-cookie");
    const cookie = setCookie ? setCookie.split(";")[0] : "";
    if (!cookie) return null;

    const crumbRes = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", {
      headers: { "User-Agent": UA, Cookie: cookie },
      signal: AbortSignal.timeout(10000),
    });
    if (!crumbRes.ok) return null;
    const crumb = (await crumbRes.text()).trim();
    if (!crumb || crumb.includes("Too Many")) return null;

    authCache = { cookie, crumb, fetchedAt: Date.now() };
    return authCache;
  } catch {
    return null;
  }
}

function rawNum(obj: unknown): number | null {
  if (typeof obj === "number" && Number.isFinite(obj)) return obj;
  if (obj && typeof obj === "object" && "raw" in obj) {
    const v = (obj as { raw?: unknown }).raw;
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

export interface LiveFetchResult {
  ticker: string;
  snapshot: LiveQuoteSnapshot | null;
  error?: string;
}

/**
 * Fetch live price, 6-month sparkline/OHLCV, avg volume, and TTM fundamentals
 * from Yahoo Finance for an IDX ticker (automatically appends .JK).
 */
export async function fetchIdxLiveStock(
  ticker: string,
  includeFundamentals = true
): Promise<LiveFetchResult> {
  const symbol = `${ticker.toUpperCase()}.JK`;
  try {
    const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol
    )}?range=6mo&interval=1d`;
    const chartRes = await fetch(chartUrl, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(12000),
    });

    if (!chartRes.ok) {
      return { ticker, snapshot: null, error: `Chart HTTP ${chartRes.status}` };
    }

    const chartJson = await chartRes.json();
    const res = chartJson?.chart?.result?.[0];
    if (!res || !res.meta) {
      return { ticker, snapshot: null, error: "Empty chart result" };
    }

    const meta = res.meta;
    const quoteSeries = res.indicators?.quote?.[0] || {};
    const closes: number[] = [];
    const dates: string[] = [];
    const volumes: number[] = [];
    const timestamps: number[] = res.timestamp || [];

    for (let i = 0; i < timestamps.length; i++) {
      const c = quoteSeries.close?.[i];
      const v = quoteSeries.volume?.[i];
      if (typeof c === "number" && Number.isFinite(c) && c > 0) {
        closes.push(Number(c.toFixed(2)));
        dates.push(new Date(timestamps[i] * 1000).toISOString().slice(0, 10));
      }
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
        volumes.push(v);
      }
    }

    const price = rawNum(meta.regularMarketPrice) ?? (closes.length > 0 ? closes[closes.length - 1] : null);
    const prevClose =
      rawNum(meta.previousClose) ??
      (closes.length >= 2 ? closes[closes.length - 2] : rawNum(meta.chartPreviousClose));
    const change =
      price !== null && prevClose !== null ? Number((price - prevClose).toFixed(2)) : null;
    const changePercent =
      change !== null && prevClose !== null && prevClose > 0
        ? Number(((change / prevClose) * 100).toFixed(2))
        : null;

    // 20-day average volume for RVOL calculation
    const recentVols = volumes.slice(-21, -1).filter((v) => v > 0);
    const avgVol20 =
      recentVols.length > 0
        ? Math.round(recentVols.reduce((a, b) => a + b, 0) / recentVols.length)
        : null;

    const latestVol =
      rawNum(meta.regularMarketVolume) ??
      (volumes.length > 0 ? volumes[volumes.length - 1] : null);

    // Keep last 45 closes for sparkline + full dates for detail chart
    const snapshot: LiveQuoteSnapshot = {
      price,
      previousClose: prevClose,
      change,
      changePercent,
      open: rawNum(meta.regularMarketOpen) ?? (quoteSeries.open?.at(-1) ?? null),
      dayHigh: rawNum(meta.regularMarketDayHigh) ?? (quoteSeries.high?.at(-1) ?? null),
      dayLow: rawNum(meta.regularMarketDayLow) ?? (quoteSeries.low?.at(-1) ?? null),
      volume: latestVol,
      avgVolume: avgVol20,
      marketCap: null,
      fiftyTwoWeekHigh: rawNum(meta.fiftyTwoWeekHigh),
      fiftyTwoWeekLow: rawNum(meta.fiftyTwoWeekLow),
      trailingPE: null,
      priceToBook: null,
      epsTrailing: null,
      bookValue: null,
      priceToSales: null,
      dividendYield: null,
      payoutRatio: null,
      roe: null,
      roa: null,
      npm: null,
      der: null,
      currentRatio: null,
      quickRatio: null,
      cashRatio: null,
      revenueTTM: null,
      netIncomeTTM: null,
      totalCash: null,
      totalDebt: null,
      sparkline: closes.slice(-60),
      historyDates: dates.slice(-60),
      syncedAt: new Date().toISOString(),
      source: "yahoo-live",
    };

    if (includeFundamentals) {
      let auth = await getYahooAuth(false);
      if (auth) {
        const modules = "financialData,defaultKeyStatistics,summaryDetail,price";
        let qUrl = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(
          symbol
        )}?modules=${modules}&crumb=${encodeURIComponent(auth.crumb)}`;

        let qRes = await fetch(qUrl, {
          headers: { "User-Agent": UA, Cookie: auth.cookie },
          signal: AbortSignal.timeout(12000),
        });

        if (qRes.status === 401 || qRes.status === 403) {
          auth = await getYahooAuth(true);
          if (auth) {
            qUrl = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(
              symbol
            )}?modules=${modules}&crumb=${encodeURIComponent(auth.crumb)}`;
            qRes = await fetch(qUrl, {
              headers: { "User-Agent": UA, Cookie: auth.cookie },
              signal: AbortSignal.timeout(12000),
            });
          }
        }

        if (qRes.ok) {
          const qj = await qRes.json();
          const r = qj?.quoteSummary?.result?.[0];
          if (r) {
            const fd = r.financialData || {};
            const ks = r.defaultKeyStatistics || {};
            const sd = r.summaryDetail || {};
            const pr = r.price || {};

            const finCurrency = String(fd.financialCurrency || "IDR").toUpperCase();
            const fxMult = finCurrency === "USD" ? await getUsdIdrRate() : 1;

            snapshot.marketCap = rawNum(pr.marketCap) ?? rawNum(sd.marketCap);
            snapshot.avgVolume =
              rawNum(sd.averageVolume) ?? rawNum(sd.averageDailyVolume10Day) ?? snapshot.avgVolume;

            const rawEps = rawNum(ks.trailingEps);
            const rawBv = rawNum(ks.bookValue);
            const rawPb = rawNum(ks.priceToBook);
            const rawPe = rawNum(sd.trailingPE) ?? rawNum(ks.trailingPE);

            // Yahoo Finance quirk for *.JK USD-reporting issuers:
            // trailingEps & trailingPE are already in quote currency (IDR),
            // whereas bookValue / totalRevenue / totalCash / totalDebt remain in USD.
            snapshot.epsTrailing = rawEps !== null ? Number(rawEps.toFixed(2)) : null;
            snapshot.trailingPE = rawPe;
            snapshot.bookValue = rawBv !== null ? Number((rawBv * fxMult).toFixed(2)) : null;

            if (fxMult > 1 && snapshot.price !== null) {
              snapshot.priceToBook =
                snapshot.bookValue && snapshot.bookValue > 0
                  ? Number((snapshot.price / snapshot.bookValue).toFixed(2))
                  : rawPb !== null && rawPb > 100
                  ? Number((rawPb / fxMult).toFixed(2))
                  : rawPb;
            } else {
              snapshot.priceToBook = rawPb;
            }

            const rawRev = rawNum(fd.totalRevenue);
            const rawNi = rawNum(ks.netIncomeToCommon);
            snapshot.revenueTTM = rawRev !== null ? Math.round(rawRev * fxMult) : null;
            snapshot.netIncomeTTM = rawNi !== null ? Math.round(rawNi * fxMult) : null;
            const rawCash = rawNum(fd.totalCash);
            const rawDebt = rawNum(fd.totalDebt);
            snapshot.totalCash = rawCash !== null ? Math.round(rawCash * fxMult) : null;
            snapshot.totalDebt = rawDebt !== null ? Math.round(rawDebt * fxMult) : null;

            const rawPsr = rawNum(sd.priceToSalesTrailing12Months);
            snapshot.priceToSales =
              fxMult > 1 && snapshot.marketCap && snapshot.revenueTTM && snapshot.revenueTTM > 0
                ? Number((snapshot.marketCap / snapshot.revenueTTM).toFixed(2))
                : rawPsr;

            const dyRaw = rawNum(sd.dividendYield) ?? rawNum(sd.trailingAnnualDividendYield);
            snapshot.dividendYield = dyRaw !== null ? Number((dyRaw * 100).toFixed(2)) : null;

            const payoutRaw = rawNum(sd.payoutRatio);
            snapshot.payoutRatio = payoutRaw !== null ? Number((payoutRaw * 100).toFixed(2)) : null;

            const roeRaw = rawNum(fd.returnOnEquity);
            snapshot.roe = roeRaw !== null ? Number((roeRaw * 100).toFixed(2)) : null;

            const roaRaw = rawNum(fd.returnOnAssets);
            snapshot.roa = roaRaw !== null ? Number((roaRaw * 100).toFixed(2)) : null;

            const npmRaw = rawNum(fd.profitMargins);
            snapshot.npm = npmRaw !== null ? Number((npmRaw * 100).toFixed(2)) : null;

            // Yahoo returns debtToEquity already as percentage (e.g. 25.8 means 25.8%)
            const derRaw = rawNum(fd.debtToEquity);
            snapshot.der = derRaw !== null ? Number(derRaw.toFixed(2)) : null;

            const currRaw = rawNum(fd.currentRatio);
            snapshot.currentRatio = currRaw !== null ? Number((currRaw * 100).toFixed(1)) : null;

            const quickRaw = rawNum(fd.quickRatio);
            snapshot.quickRatio = quickRaw !== null ? Number((quickRaw * 100).toFixed(1)) : null;
          }
        }
      }
    }

    return { ticker, snapshot };
  } catch (err) {
    return {
      ticker,
      snapshot: null,
      error: err instanceof Error ? err.message : "Unknown error",
    };
  }
}

export async function fetchIdxLiveBatch(
  tickers: string[],
  concurrency = 5,
  includeFundamentals = true
): Promise<LiveFetchResult[]> {
  const unique = [...new Set(tickers.map((t) => t.toUpperCase()))];
  const results: LiveFetchResult[] = [];
  let cursor = 0;

  async function worker() {
    while (cursor < unique.length) {
      const idx = cursor++;
      const t = unique[idx];
      const res = await fetchIdxLiveStock(t, includeFundamentals);
      results.push(res);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, unique.length) }, () => worker());
  await Promise.all(workers);
  return results;
}
