"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Bookmark,
  Database,
  Flame,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { formatIdrCompact } from "@/lib/screener-engine";
import type { EnrichedStock, UserState } from "@/lib/types";
import { FundamentalScreenerView } from "./FundamentalScreenerView";
import { ScalpingRadarView } from "./ScalpingRadarView";
import { Sparkline } from "./Sparkline";
import { StockDetailDrawer } from "./StockDetailDrawer";
import { SyncManagerView } from "./SyncManagerView";

const LS_USER_STATE_KEY = "idx-screener-user-state-v1";
const LS_LIVE_STOCKS_KEY = "idx-screener-live-stocks-v1";

export interface DashboardMeta {
  generatedAt: string;
  sourceFolder: string;
  isCloud?: boolean;
  totalTickers: number;
  liveSyncedCount: number;
  withFinancialHistoryCount: number;
  scalpingWatchlistCount: number;
  sectors: string[];
  boards: string[];
  indices: string[];
}

interface DashboardClientProps {
  initialMeta: DashboardMeta;
  initialStocks: EnrichedStock[];
  initialUserState: UserState;
}

type MainTab = "screener" | "scalping" | "watchlist" | "sync";

export function DashboardClient({
  initialMeta,
  initialStocks,
  initialUserState,
}: DashboardClientProps) {
  const [meta, setMeta] = useState<DashboardMeta>(initialMeta);
  const [stocks, setStocks] = useState<EnrichedStock[]>(initialStocks);
  const [userState, setUserState] = useState<UserState>(initialUserState);
  const [activeTab, setActiveTab] = useState<MainTab>("screener");
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [lastSyncLog, setLastSyncLog] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4000);
  };

  // Hydrate browser-persisted watchlist, notes, and live sync overrides (essential for Cloud/Vercel mode)
  useEffect(() => {
    try {
      const savedStateRaw = window.localStorage.getItem(LS_USER_STATE_KEY);
      if (savedStateRaw) {
        const parsed = JSON.parse(savedStateRaw) as Partial<UserState>;
        setUserState((prev) => ({
          customWatchlist: parsed.customWatchlist ?? prev.customWatchlist,
          scalpingWatchlist: parsed.scalpingWatchlist ?? prev.scalpingWatchlist,
          notes: { ...(prev.notes || {}), ...(parsed.notes || {}) },
        }));
      }

      const savedStocksRaw = window.localStorage.getItem(LS_LIVE_STOCKS_KEY);
      if (savedStocksRaw) {
        const map = JSON.parse(savedStocksRaw) as Record<string, EnrichedStock>;
        setStocks((prev) => {
          const next = prev.map((s) => (map[s.ticker] ? map[s.ticker] : s));
          setMeta((m) => ({
            ...m,
            liveSyncedCount: next.filter((s) => s.metrics.dataFreshness === "live").length,
          }));
          return next;
        });
      }
    } catch {
      // ignore localStorage errors
    }
  }, []);

  const persistUserStateLocal = (next: UserState) => {
    try {
      window.localStorage.setItem(LS_USER_STATE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  };

  const persistLiveOverridesLocal = (updatedList: EnrichedStock[]) => {
    try {
      const raw = window.localStorage.getItem(LS_LIVE_STOCKS_KEY);
      const map: Record<string, EnrichedStock> = raw ? JSON.parse(raw) : {};
      for (const st of updatedList) {
        map[st.ticker] = st;
      }
      window.localStorage.setItem(LS_LIVE_STOCKS_KEY, JSON.stringify(map));
    } catch {
      // ignore quota errors
    }
  };

  const watchlistSet = useMemo(
    () => new Set(userState.customWatchlist || []),
    [userState.customWatchlist]
  );

  const selectedStock = useMemo(
    () => (selectedTicker ? stocks.find((s) => s.ticker === selectedTicker) || null : null),
    [selectedTicker, stocks]
  );

  const reloadAll = async () => {
    const res = await fetch("/api/stocks");
    if (!res.ok) return;
    const data = await res.json();
    setMeta((prev) => ({ ...data.meta, isCloud: prev.isCloud }));
    setStocks(data.stocks);
    setUserState(data.userState);
  };

  const handleStockUpdated = (updated: EnrichedStock) => {
    persistLiveOverridesLocal([updated]);
    setStocks((prev) => {
      const next = prev.map((s) => (s.ticker === updated.ticker ? updated : s));
      setMeta((m) => ({
        ...m,
        liveSyncedCount: next.filter((s) => s.metrics.dataFreshness === "live").length,
      }));
      return next;
    });
  };

  const handleToggleWatchlist = async (ticker: string) => {
    setUserState((prev) => {
      const set = new Set(prev.customWatchlist || []);
      if (set.has(ticker)) set.delete(ticker);
      else set.add(ticker);
      const next = { ...prev, customWatchlist: [...set] };
      persistUserStateLocal(next);
      return next;
    });
    fetch("/api/user-state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle-watchlist", ticker }),
    }).catch(() => {});
  };

  const handleToggleScalping = async (ticker: string) => {
    setUserState((prev) => {
      const set = new Set(prev.scalpingWatchlist || []);
      if (set.has(ticker)) set.delete(ticker);
      else set.add(ticker);
      const next = { ...prev, scalpingWatchlist: [...set] };
      persistUserStateLocal(next);
      return next;
    });
    setStocks((prev) => {
      const next = prev.map((s) =>
        s.ticker === ticker
          ? { ...s, inScalpingWatchlist: !s.inScalpingWatchlist }
          : s
      );
      setMeta((m) => ({
        ...m,
        scalpingWatchlistCount: next.filter((s) => s.inScalpingWatchlist).length,
      }));
      return next;
    });
    showToast(`Radar scalping diperbarui untuk ${ticker}`);
    fetch("/api/user-state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle-scalping", ticker }),
    }).catch(() => {});
  };

  const handleSaveNote = async (ticker: string, note: string) => {
    setUserState((prev) => {
      const notes = { ...(prev.notes || {}) };
      const cleaned = note.trim();
      if (cleaned) notes[ticker] = cleaned;
      else delete notes[ticker];
      const next = { ...prev, notes };
      persistUserStateLocal(next);
      return next;
    });
    showToast(`Catatan ${ticker} tersimpan`);
    fetch("/api/user-state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save-note", ticker, note }),
    }).catch(() => {});
  };

  const handleSaveScalpingMeta = async (
    ticker: string,
    underwriter: string,
    freeFloatPct: number | null
  ) => {
    setStocks((prev) => {
      const next = prev.map((s) =>
        s.ticker === ticker
          ? {
              ...s,
              underwriter: underwriter.trim() || null,
              freeFloatPct,
            }
          : s
      );
      const changed = next.find((s) => s.ticker === ticker);
      if (changed) persistLiveOverridesLocal([changed]);
      return next;
    });
    fetch("/api/user-state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update-scalping-meta",
        ticker,
        underwriter,
        freeFloatPct,
      }),
    }).catch(() => {});
  };

  const handleRunSync = async (
    mode: "idx30" | "lq45" | "scalping" | "strategies" | "watchlist" | "tickers",
    tickers?: string[]
  ) => {
    setSyncing(true);
    try {
      const res = await fetch("/api/stocks/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, tickers, limit: 70 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync gagal");

      if (Array.isArray(data.updatedStocks) && data.updatedStocks.length > 0) {
        const updatedMap = new Map<string, EnrichedStock>(
          data.updatedStocks.map((st: EnrichedStock) => [st.ticker, st])
        );
        persistLiveOverridesLocal(data.updatedStocks);
        setStocks((prev) => {
          const next = prev.map((s) => {
            const upd = updatedMap.get(s.ticker);
            return upd ? { ...upd, inScalpingWatchlist: s.inScalpingWatchlist } : s;
          });
          setMeta((m) => ({
            ...m,
            generatedAt: new Date().toISOString(),
            liveSyncedCount: next.filter((s) => s.metrics.dataFreshness === "live").length,
          }));
          return next;
        });
      }

      const log = `Sync [${mode}] selesai: ${data.synced}/${data.totalRequested} emiten diperbarui live (${data.failed?.length || 0} gagal).`;
      setLastSyncLog(log);
      showToast(log);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal sinkronisasi";
      setLastSyncLog(`Error: ${msg}`);
      showToast(msg);
    } finally {
      setSyncing(false);
    }
  };

  const handleReimportExcel = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/import-excel", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import gagal");
      await reloadAll();
      setLastSyncLog(data.stdout || "Re-import Excel berhasil.");
      showToast("Folder Database Saham berhasil diimpor ulang!");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Import gagal";
      setLastSyncLog(`Error: ${msg}`);
      showToast(msg);
    } finally {
      setSyncing(false);
    }
  };

  // Summary metrics for header
  const undervaluedCount = useMemo(
    () => stocks.filter((s) => s.metrics.valuationStatus === "Undervalued").length,
    [stocks]
  );
  const volumeSpikeCount = useMemo(
    () => stocks.filter((s) => s.metrics.rvol !== null && s.metrics.rvol >= 1.5).length,
    [stocks]
  );
  const watchlistStocks = useMemo(
    () => stocks.filter((s) => watchlistSet.has(s.ticker)),
    [stocks, watchlistSet]
  );

  return (
    <div className="min-h-screen bg-[#080c15] text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#0b1120]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 text-slate-950 shadow-lg shadow-emerald-950/50">
              <TrendingUp className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="flex items-center gap-2 text-base font-bold tracking-tight text-white">
                IDX Screener Pro
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  BEI / *.JK
                </span>
              </h1>
              <p className="text-[11px] text-slate-400">
                Fundamental Value (Graham + PBV/PER) &amp; Scalping Radar RVOL
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#080c15] p-1">
            {[
              {
                id: "screener",
                label: "Fundamental Screener",
                icon: BarChart3,
                badge: meta.totalTickers,
              },
              {
                id: "scalping",
                label: "Scalping Radar",
                icon: Flame,
                badge: meta.scalpingWatchlistCount,
              },
              {
                id: "watchlist",
                label: "Watchlist",
                icon: Bookmark,
                badge: watchlistStocks.length,
              },
              {
                id: "sync",
                label: "Sync & ETL",
                icon: Database,
                badge: meta.liveSyncedCount,
              },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id as MainTab)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-slate-800 text-white shadow-sm"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      active
                        ? t.id === "scalping"
                          ? "text-orange-400"
                          : "text-emerald-400"
                        : ""
                    }`}
                  />
                  <span>{t.label}</span>
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                    {t.badge}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Quick Live Sync CTA */}
          <button
            onClick={() => handleRunSync("lq45")}
            disabled={syncing}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing..." : "Sync LQ45 Live"}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6">
        {/* Top Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800/90 bg-[#111827] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Universe Emiten IDX</span>
              <Database className="h-3.5 w-3.5 text-cyan-400" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-white">
                {meta.totalTickers}
              </span>
              <span className="text-[11px] text-emerald-400">
                {meta.liveSyncedCount} live Yahoo
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#111827] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Undervalued (Graham / MoS ≥ 20%)</span>
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-emerald-400">
                {undervaluedCount}
              </span>
              <span className="text-[11px] text-slate-500">kandidat value</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#111827] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Volume Spike (RVOL ≥ 1.5x)</span>
              <Activity className="h-3.5 w-3.5 text-amber-400" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-amber-300">
                {volumeSpikeCount}
              </span>
              <span className="text-[11px] text-slate-500">sinyal scalping aktif</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#111827] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Watchlist &amp; Histori Excel</span>
              <Bookmark className="h-3.5 w-3.5 text-amber-400" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-white">
                {watchlistStocks.length}
              </span>
              <span className="text-[11px] text-slate-500">
                · {meta.withFinancialHistoryCount} histori lapkeu
              </span>
            </div>
          </div>
        </div>

        {/* Tab Views */}
        {activeTab === "screener" && (
          <FundamentalScreenerView
            stocks={stocks}
            sectors={meta.sectors}
            boards={meta.boards}
            indices={meta.indices}
            watchlistSet={watchlistSet}
            onSelectStock={(st) => setSelectedTicker(st.ticker)}
            onToggleWatchlist={handleToggleWatchlist}
          />
        )}

        {activeTab === "scalping" && (
          <ScalpingRadarView
            stocks={stocks}
            onSelectStock={(st) => setSelectedTicker(st.ticker)}
            onToggleScalping={handleToggleScalping}
            onSyncScalping={() => handleRunSync("scalping")}
            syncing={syncing}
          />
        )}

        {activeTab === "watchlist" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white">
                  Watchlist Pribadi &amp; Catatan Riset
                </h2>
                <p className="text-xs text-slate-400">
                  Klik kartu untuk membuka analisa mendalam, simulator harga wajar, dan catatan Anda.
                </p>
              </div>
              <button
                onClick={() => handleRunSync("watchlist")}
                disabled={syncing}
                className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                Sync Watchlist Live
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {watchlistStocks.map((s) => {
                const m = s.metrics;
                const note = userState.notes?.[s.ticker];
                return (
                  <div
                    key={s.ticker}
                    onClick={() => setSelectedTicker(s.ticker)}
                    className="cursor-pointer rounded-xl border border-slate-800 bg-[#111827] p-4 transition hover:border-emerald-500/40 hover:bg-[#141d31]"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-lg font-bold text-white">
                            {s.ticker}
                          </span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                            {m.valuationStatus}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400">{s.name}</div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-base font-bold text-white">
                          {m.price ? `Rp ${m.price.toLocaleString("id-ID")}` : "—"}
                        </div>
                        {m.changePercent !== null && (
                          <div
                            className={`text-xs font-semibold ${
                              m.changePercent >= 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {m.changePercent >= 0 ? "+" : ""}
                            {m.changePercent.toFixed(2)}%
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="my-3 flex items-center justify-between">
                      <Sparkline data={s.live?.sparkline || []} width={120} height={32} />
                      <div className="text-right text-[11px] text-slate-400">
                        <div>
                          Wajar:{" "}
                          <strong className="font-mono text-cyan-300">
                            {m.grahamFairValue
                              ? `Rp ${Math.round(m.grahamFairValue).toLocaleString("id-ID")}`
                              : "—"}
                          </strong>
                        </div>
                        <div>
                          Mcap: <span className="font-mono">{formatIdrCompact(m.marketCap)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-slate-900/70 p-2 text-center font-mono text-[11px]">
                      <div>
                        <div className="text-[9px] text-slate-500">PBV</div>
                        <div className="font-semibold text-white">
                          {m.pbv !== null ? `${m.pbv.toFixed(2)}x` : "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] text-slate-500">PER</div>
                        <div className="font-semibold text-white">
                          {m.per !== null ? `${m.per.toFixed(1)}x` : "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] text-slate-500">ROE</div>
                        <div className="font-semibold text-emerald-300">
                          {m.roe !== null ? `${m.roe.toFixed(1)}%` : "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] text-slate-500">DY</div>
                        <div className="font-semibold text-amber-300">
                          {m.dividendYield !== null ? `${m.dividendYield.toFixed(1)}%` : "—"}
                        </div>
                      </div>
                    </div>

                    {note && (
                      <p className="mt-2.5 line-clamp-2 rounded bg-slate-900/60 px-2.5 py-1.5 text-[11px] italic text-slate-300">
                        “{note}”
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "sync" && (
          <SyncManagerView
            meta={meta}
            onRunSync={handleRunSync}
            onReimportExcel={handleReimportExcel}
            syncing={syncing}
            lastLog={lastSyncLog}
          />
        )}
      </main>

      {/* Deep-Dive Stock Detail Drawer */}
      <StockDetailDrawer
        stock={selectedStock}
        note={selectedStock ? userState.notes?.[selectedStock.ticker] || "" : ""}
        inWatchlist={selectedStock ? watchlistSet.has(selectedStock.ticker) : false}
        onClose={() => setSelectedTicker(null)}
        onStockUpdated={handleStockUpdated}
        onToggleWatchlist={handleToggleWatchlist}
        onToggleScalping={handleToggleScalping}
        onSaveNote={handleSaveNote}
        onSaveScalpingMeta={handleSaveScalpingMeta}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-emerald-500/40 bg-[#0f172a] px-4 py-3 text-xs font-medium text-emerald-200 shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
