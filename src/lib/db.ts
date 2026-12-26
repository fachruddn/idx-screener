import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DatabasePayload, LiveQuoteSnapshot, StockRecord, UserState } from "./types";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "idx-database.json");
const USER_STATE_FILE = path.join(DATA_DIR, "user-state.json");

const TMP_DIR = path.join(os.tmpdir(), "idx-screener");
const TMP_DB_FILE = path.join(TMP_DIR, "idx-database.json");
const TMP_USER_STATE_FILE = path.join(TMP_DIR, "user-state.json");

export function isCloudDeployment(): boolean {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

function safeWriteJson(primaryPath: string, fallbackPath: string, data: unknown): void {
  const payload = JSON.stringify(data, null, 2);
  if (!isCloudDeployment()) {
    try {
      fs.mkdirSync(path.dirname(primaryPath), { recursive: true });
      fs.writeFileSync(primaryPath, payload, "utf8");
      return;
    } catch {
      // Fall through to /tmp if filesystem is read-only
    }
  }
  try {
    fs.mkdirSync(path.dirname(fallbackPath), { recursive: true });
    fs.writeFileSync(fallbackPath, payload, "utf8");
  } catch {
    // Ignore if even /tmp is unavailable
  }
}

export function readDatabase(): DatabasePayload {
  const candidates = isCloudDeployment() ? [TMP_DB_FILE, DB_FILE] : [DB_FILE, TMP_DB_FILE];
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      try {
        return JSON.parse(fs.readFileSync(file, "utf8")) as DatabasePayload;
      } catch {
        // try next candidate
      }
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    sourceFolder: "Database Saham (Excel ETL)",
    totalTickers: 0,
    liveSyncedCount: 0,
    withFinancialHistoryCount: 0,
    scalpingWatchlistCount: 0,
    sectors: [],
    boards: [],
    indices: [],
    stocks: [],
  };
}

export function writeDatabase(db: DatabasePayload): void {
  db.generatedAt = new Date().toISOString();
  db.totalTickers = db.stocks.length;
  db.liveSyncedCount = db.stocks.filter((s) => s.live?.source === "yahoo-live").length;
  db.withFinancialHistoryCount = db.stocks.filter((s) =>
    s.history.some((h) => h.revenue !== null || h.equity !== null)
  ).length;
  db.scalpingWatchlistCount = db.stocks.filter((s) => s.inScalpingWatchlist).length;
  safeWriteJson(DB_FILE, TMP_DB_FILE, db);
}

export function mergeLiveSnapshots(
  updates: Map<string, LiveQuoteSnapshot>
): DatabasePayload {
  const db = readDatabase();
  const byTicker = new Map<string, StockRecord>();
  for (const s of db.stocks) byTicker.set(s.ticker, s);

  for (const [ticker, snap] of updates.entries()) {
    const existing = byTicker.get(ticker);
    if (existing) {
      existing.live = snap;
      if (snap.marketCap && snap.price && snap.price > 0 && !existing.shares) {
        existing.shares = Math.round(snap.marketCap / snap.price);
      }
    }
  }

  writeDatabase(db);
  return db;
}

export function readUserState(): UserState {
  const candidates = isCloudDeployment()
    ? [TMP_USER_STATE_FILE, USER_STATE_FILE]
    : [USER_STATE_FILE, TMP_USER_STATE_FILE];

  for (const file of candidates) {
    if (fs.existsSync(file)) {
      try {
        return JSON.parse(fs.readFileSync(file, "utf8")) as UserState;
      } catch {
        // try next
      }
    }
  }

  return {
    customWatchlist: ["BBCA", "BMRI", "BBRI", "ASII", "ADRO", "DSNG", "PTBA", "TLKM"],
    scalpingWatchlist: [],
    notes: {},
  };
}

export function writeUserState(state: UserState): UserState {
  safeWriteJson(USER_STATE_FILE, TMP_USER_STATE_FILE, state);
  return state;
}
