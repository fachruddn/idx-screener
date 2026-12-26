import { NextResponse } from "next/server";
import { readDatabase, readUserState } from "@/lib/db";
import { enrichStock } from "@/lib/screener-engine";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = readDatabase();
  const userState = readUserState();
  const scalpingSet = new Set(userState.scalpingWatchlist || []);

  const enriched = db.stocks.map((stock) => {
    const merged = {
      ...stock,
      inScalpingWatchlist: stock.inScalpingWatchlist || scalpingSet.has(stock.ticker),
    };
    return enrichStock(merged);
  });

  return NextResponse.json({
    meta: {
      generatedAt: db.generatedAt,
      sourceFolder: db.sourceFolder,
      totalTickers: db.totalTickers,
      liveSyncedCount: db.liveSyncedCount,
      withFinancialHistoryCount: db.withFinancialHistoryCount,
      scalpingWatchlistCount: enriched.filter((s) => s.inScalpingWatchlist).length,
      sectors: db.sectors,
      boards: db.boards,
      indices: db.indices,
    },
    userState,
    stocks: enriched,
  });
}
