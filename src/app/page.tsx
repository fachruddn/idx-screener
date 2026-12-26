import React from "react";
import { DashboardClient } from "@/components/DashboardClient";
import { isCloudDeployment, readDatabase, readUserState } from "@/lib/db";
import { enrichStock } from "@/lib/screener-engine";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const db = readDatabase();
  const userState = readUserState();
  const scalpingSet = new Set(userState.scalpingWatchlist || []);

  const enriched = db.stocks.map((s) =>
    enrichStock({
      ...s,
      inScalpingWatchlist: s.inScalpingWatchlist || scalpingSet.has(s.ticker),
    })
  );

  const meta = {
    generatedAt: db.generatedAt,
    sourceFolder: db.sourceFolder,
    isCloud: isCloudDeployment(),
    totalTickers: db.totalTickers,
    liveSyncedCount: db.liveSyncedCount,
    withFinancialHistoryCount: db.withFinancialHistoryCount,
    scalpingWatchlistCount: enriched.filter((s) => s.inScalpingWatchlist).length,
    sectors: db.sectors,
    boards: db.boards,
    indices: db.indices,
  };

  return (
    <DashboardClient
      initialMeta={meta}
      initialStocks={enriched}
      initialUserState={userState}
    />
  );
}
