import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import XLSX from "xlsx";

const DEFAULT_SOURCE_DIR =
  process.env.DATABASE_SAHAM_DIR ||
  path.join(os.homedir(), "OneDrive", "Desktop", "Database Saham");

const OUT_FILE = path.resolve(process.cwd(), "data", "idx-database.json");
const USER_STATE_FILE = path.resolve(process.cwd(), "data", "user-state.json");

function toNum(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const cleaned = v
      .replace(/Rp/gi, "")
      .replace(/Milyar/gi, "")
      .replace(/,/g, "")
      .replace(/%/g, "")
      .replace(/x$/i, "")
      .trim();
    if (!cleaned || cleaned === "-" || cleaned.startsWith("#") || cleaned.startsWith("Err")) {
      return null;
    }
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function excelSerialToIso(v) {
  if (typeof v === "number" && v > 20000 && v < 80000) {
    const utcDays = Math.floor(v - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  }
  if (typeof v === "string" && v.trim()) {
    const parsed = new Date(v.trim());
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
    return v.trim();
  }
  return null;
}

function cleanTicker(v) {
  if (!v) return null;
  const t = String(v).trim().toUpperCase().replace(/\.JK$/i, "");
  if (/^[A-Z]{4}$/.test(t)) return t;
  return null;
}

function parseStrategiesTxt(filePath) {
  const map = new Map(); // ticker -> Set(strategy)
  if (!fs.existsSync(filePath)) return map;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  let currentStrategy = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^[A-Za-z]{4}$/.test(line) && currentStrategy) {
      const t = line.toUpperCase();
      if (!map.has(t)) map.set(t, new Set());
      map.get(t).add(currentStrategy);
    } else if (!/^[A-Za-z]{4}$/.test(line)) {
      currentStrategy = line;
    }
  }
  return map;
}

function parseIndicesFolder(sourceDir) {
  const map = new Map(); // ticker -> Set(indexName)
  const candidates = fs
    .readdirSync(sourceDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.includes("evaluasi-indeks"))
    .sort((a, b) => b.name.localeCompare(a.name)); // newest first

  if (candidates.length === 0) return map;
  const dir = path.join(sourceDir, candidates[0].name);
  const indexPatterns = [
    { match: "IDX30", label: "IDX30" },
    { match: "LQ45", label: "LQ45" },
    { match: "IDX80", label: "IDX80" },
    { match: "KOMPAS100", label: "KOMPAS100" },
    { match: "PEFINDO25", label: "PEFINDO25" },
    { match: "BISNIS-27", label: "BISNIS-27" },
  ];

  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith(".xlsx")) continue;
    const upper = file.toUpperCase();
    const matched = indexPatterns.find((p) => upper.includes(p.match));
    if (!matched) continue;

    try {
      const wb = XLSX.readFile(path.join(dir, file));
      for (const sheetName of wb.SheetNames) {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1 });
        for (const row of rows) {
          if (!Array.isArray(row)) continue;
          for (const cell of row.slice(0, 4)) {
            const t = cleanTicker(cell);
            if (t) {
              if (!map.has(t)) map.set(t, new Set());
              map.get(t).add(matched.label);
            }
          }
        }
      }
    } catch (err) {
      console.warn(`Skip index file ${file}:`, err.message);
    }
  }
  return map;
}

export function runImport(sourceDir = DEFAULT_SOURCE_DIR) {
  console.log(`Importing IDX data from: ${sourceDir}`);

  // Preserve existing live cache if already synced
  const existingLive = new Map();
  if (fs.existsSync(OUT_FILE)) {
    try {
      const prev = JSON.parse(fs.readFileSync(OUT_FILE, "utf8"));
      for (const s of prev.stocks || []) {
        if (s.live && s.live.source === "yahoo-live") {
          existingLive.set(s.ticker, s.live);
        }
      }
    } catch {
      // ignore corrupt cache
    }
  }

  const stocksMap = new Map();

  const ensureStock = (ticker, name = "") => {
    if (!stocksMap.has(ticker)) {
      stocksMap.set(ticker, {
        ticker,
        name: name || ticker,
        sector: "Lainnya",
        listingDate: null,
        board: "Pengembangan",
        shares: null,
        indices: [],
        strategies: [],
        inScalpingWatchlist: false,
        underwriter: null,
        freeFloatPct: null,
        balanceDetail: null,
        history: [],
        live: existingLive.get(ticker) || null,
      });
    } else if (name && stocksMap.get(ticker).name === ticker) {
      stocksMap.get(ticker).name = name;
    }
    return stocksMap.get(ticker);
  };

  // 1. Daftar Saham.xlsx (master list of ~864 IDX stocks)
  const daftarPath = path.join(sourceDir, "Daftar Saham.xlsx");
  if (fs.existsSync(daftarPath)) {
    const wb = XLSX.readFile(daftarPath);
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row) continue;
      const ticker = cleanTicker(row[0]);
      if (!ticker) continue;
      const st = ensureStock(ticker, String(row[1] || ticker).trim());
      st.sector = String(row[2] || "Lainnya").trim() || "Lainnya";
      st.listingDate = excelSerialToIso(row[3]);
      st.shares = toNum(row[4]);
      st.board = String(row[5] || "Pengembangan").trim() || "Pengembangan";
    }
    console.log(`Loaded Daftar Saham: ${stocksMap.size} tickers`);
  }

  // 2. Monitoring Saham Scalping.xlsx (scalping watchlist + underwriter + free float %)
  const scalpingPath = path.join(sourceDir, "Monitoring Saham Scalping.xlsx");
  let scalpingCount = 0;
  if (fs.existsSync(scalpingPath)) {
    const wb = XLSX.readFile(scalpingPath);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row) continue;
      const ticker = cleanTicker(row[0]);
      if (!ticker) continue;
      const st = ensureStock(ticker);
      st.inScalpingWatchlist = true;
      scalpingCount++;

      const uw = row[12] ? String(row[12]).trim() : "";
      if (uw && uw !== "-") st.underwriter = uw;

      const ffRaw = toNum(row[13]);
      if (ffRaw !== null) {
        st.freeFloatPct = ffRaw <= 1 ? Number((ffRaw * 100).toFixed(2)) : Number(ffRaw.toFixed(2));
      }

      const shares = toNum(row[11]);
      if (shares && !st.shares) st.shares = shares;

      // Fallback seed snapshot if no yahoo-live yet
      if (!st.live) {
        const price = toNum(row[2]);
        const change = toNum(row[3]);
        const changePctRaw = toNum(row[4]);
        const volume = toNum(row[6]);
        const avgVolume = toNum(row[7]);
        const marketCap = toNum(row[8]);
        const pe = toNum(row[9]);
        const eps = toNum(row[10]);

        if (price !== null) {
          st.live = {
            price,
            previousClose: change !== null ? price - change : null,
            change,
            changePercent:
              changePctRaw !== null
                ? Math.abs(changePctRaw) < 1
                  ? Number((changePctRaw * 100).toFixed(2))
                  : changePctRaw
                : null,
            open: null,
            dayHigh: null,
            dayLow: null,
            volume,
            avgVolume,
            marketCap,
            fiftyTwoWeekHigh: null,
            fiftyTwoWeekLow: null,
            trailingPE: pe,
            priceToBook: null,
            epsTrailing: eps,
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
            sparkline: [],
            syncedAt: "2023-05-23T00:00:00.000Z",
            source: "excel-seed",
          };
        }
      }
    }
    console.log(`Loaded Monitoring Saham Scalping: ${scalpingCount} watchlist tickers`);
  }

  // 3. Analisa Saham.xlsx (Lapkeu 2016-2022, Kas & Hutang, Harga Saham, Dividen)
  const analisaPath = path.join(sourceDir, "Analisa Saham.xlsx");
  let finHistCount = 0;
  if (fs.existsSync(analisaPath)) {
    const wb = XLSX.readFile(analisaPath);
    const years = [2016, 2017, 2018, 2019, 2020, 2021, 2022];

    const historyByTicker = new Map();
    const getYearRow = (ticker, year) => {
      if (!historyByTicker.has(ticker)) historyByTicker.set(ticker, new Map());
      const yMap = historyByTicker.get(ticker);
      if (!yMap.has(year)) {
        yMap.set(year, {
          year,
          assets: null,
          liabilities: null,
          equity: null,
          revenue: null,
          netIncome: null,
          closePrice: null,
          dividendPerShare: null,
        });
      }
      return yMap.get(year);
    };

    // Sheet: Lapkeu
    if (wb.Sheets["Lapkeu"]) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets["Lapkeu"], { header: 1 });
      for (let i = 3; i < rows.length; i++) {
        const row = rows[i];
        if (!row) continue;
        const ticker = cleanTicker(row[0]);
        if (!ticker) continue;
        const st = ensureStock(ticker, String(row[1] || ticker).trim());
        const shares = toNum(row[2]);
        if (shares && (!st.shares || st.shares === 0)) st.shares = shares;

        let hasAny = false;
        years.forEach((yr, idx) => {
          const assets = toNum(row[3 + idx]);
          const liabilities = toNum(row[14 + idx]);
          const equity = toNum(row[25 + idx]);
          const revenue = toNum(row[36 + idx]);
          const netIncome = toNum(row[47 + idx]);
          if (
            assets !== null ||
            liabilities !== null ||
            equity !== null ||
            revenue !== null ||
            netIncome !== null
          ) {
            hasAny = true;
            const rec = getYearRow(ticker, yr);
            rec.assets = assets;
            rec.liabilities = liabilities;
            rec.equity = equity;
            rec.revenue = revenue;
            rec.netIncome = netIncome;
          }
        });
        if (hasAny) finHistCount++;
      }
    }

    // Sheet: Kas & Hutang
    if (wb.Sheets["Kas & Hutang"]) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets["Kas & Hutang"], { header: 1 });
      for (let i = 3; i < rows.length; i++) {
        const row = rows[i];
        if (!row) continue;
        const ticker = cleanTicker(row[0]);
        if (!ticker) continue;
        const cash = toNum(row[1]);
        const inventory = toNum(row[2]);
        const currentAssets = toNum(row[3]);
        const shortTermLiabilities = toNum(row[4]);
        const longTermLiabilities = toNum(row[5]);
        if (
          cash !== null ||
          inventory !== null ||
          currentAssets !== null ||
          shortTermLiabilities !== null ||
          longTermLiabilities !== null
        ) {
          const st = ensureStock(ticker);
          st.balanceDetail = {
            cash,
            inventory,
            currentAssets,
            shortTermLiabilities,
            longTermLiabilities,
            periodLabel: row[7] ? String(row[7]).trim() : "2023 Q1",
          };
        }
      }
    }

    // Sheet: Harga Saham (2016..2023)
    if (wb.Sheets["Harga Saham"]) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets["Harga Saham"], { header: 1 });
      const priceYears = [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023];
      for (let i = 2; i < rows.length; i++) {
        const row = rows[i];
        if (!row) continue;
        const ticker = cleanTicker(row[0]);
        if (!ticker) continue;
        priceYears.forEach((yr, idx) => {
          const p = toNum(row[1 + idx]);
          if (p !== null && p > 0) {
            const rec = getYearRow(ticker, yr);
            rec.closePrice = p;
          }
        });
      }
    }

    // Sheet: Dividen (2016..2023)
    if (wb.Sheets["Dividen"]) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets["Dividen"], { header: 1 });
      const divYears = [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023];
      for (let i = 2; i < rows.length; i++) {
        const row = rows[i];
        if (!row) continue;
        const ticker = cleanTicker(row[0]);
        if (!ticker) continue;
        divYears.forEach((yr, idx) => {
          const d = toNum(row[1 + idx]);
          if (d !== null && d > 0) {
            const rec = getYearRow(ticker, yr);
            rec.dividendPerShare = d;
          }
        });
      }
    }

    for (const [ticker, yMap] of historyByTicker.entries()) {
      const st = ensureStock(ticker);
      st.history = [...yMap.values()].sort((a, b) => a.year - b.year);
    }

    console.log(`Loaded Analisa Saham financial history for ${finHistCount} tickers`);
  }

  // 4. Strategy lists from Buffettology Sustainable Growth.txt
  const stratMap = parseStrategiesTxt(
    path.join(sourceDir, "Buffettology Sustainable Growth.txt")
  );
  for (const [ticker, set] of stratMap.entries()) {
    const st = ensureStock(ticker);
    st.strategies = [...set];
  }

  // 5. IDX Index memberships (IDX30, LQ45, IDX80, KOMPAS100, etc.)
  const indexMap = parseIndicesFolder(sourceDir);
  for (const [ticker, set] of indexMap.entries()) {
    const st = ensureStock(ticker);
    st.indices = [...set].sort();
  }

  const stocks = [...stocksMap.values()].sort((a, b) => a.ticker.localeCompare(b.ticker));
  const sectors = [...new Set(stocks.map((s) => s.sector))].sort();
  const boards = [...new Set(stocks.map((s) => s.board))].sort();
  const indices = [...new Set(stocks.flatMap((s) => s.indices))].sort();

  const payload = {
    generatedAt: new Date().toISOString(),
    sourceFolder: "Database Saham (Local Excel ETL)",
    totalTickers: stocks.length,
    liveSyncedCount: stocks.filter((s) => s.live?.source === "yahoo-live").length,
    withFinancialHistoryCount: stocks.filter((s) =>
      s.history.some((h) => h.revenue !== null || h.equity !== null)
    ).length,
    scalpingWatchlistCount: stocks.filter((s) => s.inScalpingWatchlist).length,
    sectors,
    boards,
    indices,
    stocks,
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2), "utf8");

  if (!fs.existsSync(USER_STATE_FILE)) {
    const initialUserState = {
      customWatchlist: ["BBCA", "BMRI", "BBRI", "ASII", "ADRO", "DSNG", "PTBA", "TLKM", "ICBP", "MPMX"],
      scalpingWatchlist: stocks.filter((s) => s.inScalpingWatchlist).map((s) => s.ticker),
      notes: {
        DSNG: "Contoh emiten dari Analisa Saham.xlsx — PBV rendah, margin solid, rutin dividen.",
      },
    };
    fs.writeFileSync(USER_STATE_FILE, JSON.stringify(initialUserState, null, 2), "utf8");
  }

  console.log(
    `Saved ${payload.totalTickers} IDX tickers (${payload.withFinancialHistoryCount} with lapkeu history, ${payload.scalpingWatchlistCount} scalping) -> ${OUT_FILE}`
  );
  return payload;
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}` || process.argv[1]?.endsWith("import-database-saham.mjs")) {
  runImport();
}
