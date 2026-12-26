import fs from "node:fs";
import path from "node:path";

const DB_FILE = path.resolve(process.cwd(), "data", "idx-database.json");
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function rawNum(obj) {
  if (typeof obj === "number" && Number.isFinite(obj)) return obj;
  if (obj && typeof obj === "object" && "raw" in obj) {
    const v = obj.raw;
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

async function getAuth() {
  const cRes = await fetch("https://fc.yahoo.com", {
    headers: { "User-Agent": UA },
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });
  const setCookie = cRes.headers.get("set-cookie");
  const cookie = setCookie ? setCookie.split(";")[0] : "";
  const crumbRes = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", {
    headers: { "User-Agent": UA, Cookie: cookie },
    signal: AbortSignal.timeout(10000),
  });
  const crumb = (await crumbRes.text()).trim();
  return { cookie, crumb };
}

async function getUsdIdrRate() {
  try {
    const res = await fetch(
      "https://query1.finance.yahoo.com/v8/finance/chart/USDIDR=X?range=5d&interval=1d",
      { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) }
    );
    if (res.ok) {
      const j = await res.json();
      const p = j?.chart?.result?.[0]?.meta?.regularMarketPrice;
      if (typeof p === "number" && Number.isFinite(p) && p > 10000 && p < 30000) return p;
    }
  } catch {
    // fallback
  }
  return 16200;
}

async function fetchOne(ticker, auth, usdIdr) {
  const symbol = `${ticker}.JK`;
  try {
    const chartRes = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=6mo&interval=1d`,
      { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(12000) }
    );
    if (!chartRes.ok) return null;
    const cj = await chartRes.json();
    const res = cj?.chart?.result?.[0];
    if (!res?.meta) return null;

    const meta = res.meta;
    const qs = res.indicators?.quote?.[0] || {};
    const closes = [];
    const dates = [];
    const volumes = [];
    const ts = res.timestamp || [];
    for (let i = 0; i < ts.length; i++) {
      const c = qs.close?.[i];
      const v = qs.volume?.[i];
      if (typeof c === "number" && Number.isFinite(c) && c > 0) {
        closes.push(Number(c.toFixed(2)));
        dates.push(new Date(ts[i] * 1000).toISOString().slice(0, 10));
      }
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) volumes.push(v);
    }

    const price = rawNum(meta.regularMarketPrice) ?? closes.at(-1) ?? null;
    const prevClose = rawNum(meta.previousClose) ?? closes.at(-2) ?? rawNum(meta.chartPreviousClose);
    const change = price !== null && prevClose !== null ? Number((price - prevClose).toFixed(2)) : null;
    const changePercent =
      change !== null && prevClose ? Number(((change / prevClose) * 100).toFixed(2)) : null;
    const recentVols = volumes.slice(-21, -1).filter((v) => v > 0);
    const avgVol20 =
      recentVols.length > 0
        ? Math.round(recentVols.reduce((a, b) => a + b, 0) / recentVols.length)
        : null;

    const snap = {
      price,
      previousClose: prevClose,
      change,
      changePercent,
      open: rawNum(meta.regularMarketOpen) ?? qs.open?.at(-1) ?? null,
      dayHigh: rawNum(meta.regularMarketDayHigh) ?? qs.high?.at(-1) ?? null,
      dayLow: rawNum(meta.regularMarketDayLow) ?? qs.low?.at(-1) ?? null,
      volume: rawNum(meta.regularMarketVolume) ?? volumes.at(-1) ?? null,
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

    if (auth?.crumb) {
      const qRes = await fetch(
        `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(
          symbol
        )}?modules=financialData,defaultKeyStatistics,summaryDetail,price&crumb=${encodeURIComponent(
          auth.crumb
        )}`,
        {
          headers: { "User-Agent": UA, Cookie: auth.cookie },
          signal: AbortSignal.timeout(12000),
        }
      );
      if (qRes.ok) {
        const qj = await qRes.json();
        const r = qj?.quoteSummary?.result?.[0];
        if (r) {
          const fd = r.financialData || {};
          const ks = r.defaultKeyStatistics || {};
          const sd = r.summaryDetail || {};
          const pr = r.price || {};
          const finCurr = String(fd.financialCurrency || "IDR").toUpperCase();
          const fx = finCurr === "USD" ? usdIdr : 1;

          snap.marketCap = rawNum(pr.marketCap) ?? rawNum(sd.marketCap);
          snap.avgVolume =
            rawNum(sd.averageVolume) ?? rawNum(sd.averageDailyVolume10Day) ?? snap.avgVolume;

          const rawEps = rawNum(ks.trailingEps);
          const rawBv = rawNum(ks.bookValue);
          const rawPb = rawNum(ks.priceToBook);
          const rawPe = rawNum(sd.trailingPE) ?? rawNum(ks.trailingPE);

          snap.epsTrailing = rawEps !== null ? Number(rawEps.toFixed(2)) : null;
          snap.trailingPE = rawPe;
          snap.bookValue = rawBv !== null ? Number((rawBv * fx).toFixed(2)) : null;

          if (fx > 1 && snap.price !== null) {
            snap.priceToBook =
              snap.bookValue && snap.bookValue > 0
                ? Number((snap.price / snap.bookValue).toFixed(2))
                : rawPb !== null && rawPb > 100
                ? Number((rawPb / fx).toFixed(2))
                : rawPb;
          } else {
            snap.priceToBook = rawPb;
          }

          const rawRev = rawNum(fd.totalRevenue);
          const rawNi = rawNum(ks.netIncomeToCommon);
          snap.revenueTTM = rawRev !== null ? Math.round(rawRev * fx) : null;
          snap.netIncomeTTM = rawNi !== null ? Math.round(rawNi * fx) : null;
          const rawCash = rawNum(fd.totalCash);
          const rawDebt = rawNum(fd.totalDebt);
          snap.totalCash = rawCash !== null ? Math.round(rawCash * fx) : null;
          snap.totalDebt = rawDebt !== null ? Math.round(rawDebt * fx) : null;

          const rawPsr = rawNum(sd.priceToSalesTrailing12Months);
          snap.priceToSales =
            fx > 1 && snap.marketCap && snap.revenueTTM && snap.revenueTTM > 0
              ? Number((snap.marketCap / snap.revenueTTM).toFixed(2))
              : rawPsr;

          const dy = rawNum(sd.dividendYield) ?? rawNum(sd.trailingAnnualDividendYield);
          snap.dividendYield = dy !== null ? Number((dy * 100).toFixed(2)) : null;
          const po = rawNum(sd.payoutRatio);
          snap.payoutRatio = po !== null ? Number((po * 100).toFixed(2)) : null;
          const roe = rawNum(fd.returnOnEquity);
          snap.roe = roe !== null ? Number((roe * 100).toFixed(2)) : null;
          const roa = rawNum(fd.returnOnAssets);
          snap.roa = roa !== null ? Number((roa * 100).toFixed(2)) : null;
          const npm = rawNum(fd.profitMargins);
          snap.npm = npm !== null ? Number((npm * 100).toFixed(2)) : null;
          const der = rawNum(fd.debtToEquity);
          snap.der = der !== null ? Number(der.toFixed(2)) : null;
          const cr = rawNum(fd.currentRatio);
          snap.currentRatio = cr !== null ? Number((cr * 100).toFixed(1)) : null;
          const qr = rawNum(fd.quickRatio);
          snap.quickRatio = qr !== null ? Number((qr * 100).toFixed(1)) : null;
        }
      }
    }
    return snap;
  } catch {
    return null;
  }
}

async function main() {
  const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  const auth = await getAuth();
  const usdIdr = await getUsdIdrRate();
  console.log("Auth ready:", Boolean(auth.crumb), "USD/IDR:", usdIdr);

  // Pick high-priority initial set: IDX30 + key strategy stocks + top 25 scalping + financial-history tickers
  const prioritySet = new Set();
  for (const s of db.stocks) {
    if (s.indices.includes("IDX30")) prioritySet.add(s.ticker);
    if (s.history.some((h) => h.revenue !== null)) prioritySet.add(s.ticker);
    if (s.strategies.includes("Buffettology Sustainable Growth")) prioritySet.add(s.ticker);
    if (s.strategies.includes("Dividend Stocks")) prioritySet.add(s.ticker);
  }
  const scalpingTickers = db.stocks.filter((s) => s.inScalpingWatchlist).slice(0, 28);
  for (const s of scalpingTickers) prioritySet.add(s.ticker);

  const targets = [...prioritySet].slice(0, 85);
  console.log(`Syncing ${targets.length} priority IDX tickers from Yahoo Finance...`);

  const byTicker = new Map(db.stocks.map((s) => [s.ticker, s]));
  let cursor = 0;
  let ok = 0;
  let fail = 0;

  async function worker() {
    while (cursor < targets.length) {
      const t = targets[cursor++];
      const snap = await fetchOne(t, auth, usdIdr);
      if (snap) {
        const st = byTicker.get(t);
        if (st) {
          st.live = snap;
          ok++;
        }
      } else {
        fail++;
      }
    }
  }

  await Promise.all(Array.from({ length: 6 }, () => worker()));

  db.generatedAt = new Date().toISOString();
  db.liveSyncedCount = db.stocks.filter((s) => s.live?.source === "yahoo-live").length;
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
  console.log(`Done! Synced ${ok} tickers live (${fail} failed). Total live in DB: ${db.liveSyncedCount}`);
}

main();
