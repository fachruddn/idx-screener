import { NextResponse } from "next/server";
import { mergeLiveSnapshots, readDatabase, readUserState } from "@/lib/db";
import { enrichStock } from "@/lib/screener-engine";
import type { LiveQuoteSnapshot } from "@/lib/types";
import { fetchIdxLiveBatch } from "@/lib/yahoo-client";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      mode?: "lq45" | "idx30" | "scalping" | "strategies" | "watchlist" | "tickers";
      tickers?: string[];
      limit?: number;
    };

    const db = readDatabase();
    const userState = readUserState();
    const mode = body.mode || "lq45";
    const limit = Math.min(Math.max(body.limit || 50, 1), 100);

    let targets: string[] = [];

    if (mode === "tickers" && Array.isArray(body.tickers)) {
      targets = body.tickers.map((t) => String(t).trim().toUpperCase()).filter(Boolean);
    } else if (mode === "idx30") {
      targets = db.stocks.filter((s) => s.indices.includes("IDX30")).map((s) => s.ticker);
    } else if (mode === "lq45") {
      targets = db.stocks.filter((s) => s.indices.includes("LQ45")).map((s) => s.ticker);
    } else if (mode === "scalping") {
      const set = new Set([
        ...db.stocks.filter((s) => s.inScalpingWatchlist).map((s) => s.ticker),
        ...(userState.scalpingWatchlist || []),
      ]);
      targets = [...set];
    } else if (mode === "strategies") {
      targets = db.stocks.filter((s) => s.strategies.length > 0).map((s) => s.ticker);
    } else if (mode === "watchlist") {
      targets = userState.customWatchlist || [];
    }

    targets = [...new Set(targets)].slice(0, limit);
    if (targets.length === 0) {
      return NextResponse.json({ synced: 0, failed: [], message: "Tidak ada ticker target." });
    }

    const results = await fetchIdxLiveBatch(targets, 5, true);
    const map = new Map<string, LiveQuoteSnapshot>();
    const failed: { ticker: string; error: string }[] = [];

    for (const r of results) {
      if (r.snapshot) {
        map.set(r.ticker, r.snapshot);
      } else {
        failed.push({ ticker: r.ticker, error: r.error || "Failed" });
      }
    }

    const updatedDb = mergeLiveSnapshots(map);
    const updatedStocks = updatedDb.stocks
      .filter((s) => map.has(s.ticker))
      .map((s) => enrichStock(s));

    return NextResponse.json({
      synced: map.size,
      totalRequested: targets.length,
      failed,
      liveSyncedCount: updatedDb.liveSyncedCount,
      updatedStocks,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sync failed" },
      { status: 500 }
    );
  }
}
