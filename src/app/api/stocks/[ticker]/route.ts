import { NextResponse } from "next/server";
import { mergeLiveSnapshots, readDatabase, readUserState } from "@/lib/db";
import { enrichStock } from "@/lib/screener-engine";
import type { LiveQuoteSnapshot } from "@/lib/types";
import { fetchIdxLiveStock } from "@/lib/yahoo-client";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(
  request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const { ticker: rawTicker } = await context.params;
  const ticker = rawTicker.trim().toUpperCase();
  const { searchParams } = new URL(request.url);
  const refresh = searchParams.get("refresh") === "1";

  let db = readDatabase();
  const stock = db.stocks.find((s) => s.ticker === ticker);
  if (!stock) {
    return NextResponse.json({ error: `Ticker ${ticker} tidak ditemukan` }, { status: 404 });
  }

  let syncError: string | null = null;
  if (refresh || stock.live?.source !== "yahoo-live") {
    const res = await fetchIdxLiveStock(ticker, true);
    if (res.snapshot) {
      const m = new Map<string, LiveQuoteSnapshot>();
      m.set(ticker, res.snapshot);
      db = mergeLiveSnapshots(m);
    } else {
      syncError = res.error || "Gagal mengambil data live";
    }
  }

  const latest = db.stocks.find((s) => s.ticker === ticker)!;
  const userState = readUserState();

  return NextResponse.json({
    stock: enrichStock(latest),
    note: userState.notes?.[ticker] || "",
    inCustomWatchlist: (userState.customWatchlist || []).includes(ticker),
    inScalpingWatchlist:
      latest.inScalpingWatchlist || (userState.scalpingWatchlist || []).includes(ticker),
    syncError,
  });
}
