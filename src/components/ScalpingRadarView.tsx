"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  Flame,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Zap,
} from "lucide-react";
import { formatIdrCompact, formatNumberCompact } from "@/lib/screener-engine";
import type { EnrichedStock } from "@/lib/types";
import { Sparkline } from "./Sparkline";

interface ScalpingRadarViewProps {
  stocks: EnrichedStock[];
  onSelectStock: (stock: EnrichedStock) => void;
  onToggleScalping: (ticker: string) => void;
  onSyncScalping: () => Promise<void>;
  syncing: boolean;
}

export function ScalpingRadarView({
  stocks,
  onSelectStock,
  onToggleScalping,
  onSyncScalping,
  syncing,
}: ScalpingRadarViewProps) {
  const [scope, setScope] = useState<"watchlist" | "all-live">("watchlist");
  const [search, setSearch] = useState("");
  const [priceBand, setPriceBand] = useState<"all" | "50-200" | "50-500" | "500+">("all");
  const [minRvol, setMinRvol] = useState<number>(0);
  const [maxFloat, setMaxFloat] = useState<number | null>(null);
  const [addTicker, setAddTicker] = useState("");

  const baseList = useMemo(() => {
    if (scope === "watchlist") {
      return stocks.filter((s) => s.inScalpingWatchlist);
    }
    return stocks.filter((s) => s.metrics.dataFreshness === "live");
  }, [stocks, scope]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseList
      .filter((s) => {
        const m = s.metrics;
        if (q) {
          const hay = `${s.ticker} ${s.name} ${s.underwriter ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (priceBand === "50-200" && (!m.price || m.price < 50 || m.price > 200)) return false;
        if (priceBand === "50-500" && (!m.price || m.price < 50 || m.price > 500)) return false;
        if (priceBand === "500+" && (!m.price || m.price < 500)) return false;
        if (minRvol > 0 && (!m.rvol || m.rvol < minRvol)) return false;
        if (maxFloat !== null && (s.freeFloatPct === null || s.freeFloatPct > maxFloat)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ar = a.metrics.rvol ?? -1;
        const br = b.metrics.rvol ?? -1;
        if (br !== ar) return br - ar;
        return (b.metrics.valueTradedIdr ?? 0) - (a.metrics.valueTradedIdr ?? 0);
      });
  }, [baseList, search, priceBand, minRvol, maxFloat]);

  const breakoutCount = baseList.filter(
    (s) => s.metrics.rvol !== null && s.metrics.rvol >= 1.5
  ).length;
  const greenCount = baseList.filter(
    (s) => s.metrics.changePercent !== null && s.metrics.changePercent > 0
  ).length;
  const liveCount = baseList.filter((s) => s.metrics.dataFreshness === "live").length;

  const handleAddTicker = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = addTicker.trim().toUpperCase();
    if (!cleaned) return;
    const exists = stocks.find((s) => s.ticker === cleaned);
    if (exists && !exists.inScalpingWatchlist) {
      onToggleScalping(cleaned);
    }
    setAddTicker("");
  };

  return (
    <div className="space-y-4">
      {/* Scalping KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Radar Scalping</span>
            <Flame className="h-4 w-4 text-orange-400" />
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-white">
            {baseList.length} <span className="text-xs font-normal text-slate-400">emiten</span>
          </div>
          <div className="text-[11px] text-slate-500">
            {liveCount} sudah sync live Yahoo
          </div>
        </div>

        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5">
          <div className="flex items-center justify-between text-[11px] text-amber-300">
            <span>Volume Spike (RVOL ≥ 1.5x)</span>
            <Zap className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-amber-300">
            {breakoutCount}
          </div>
          <div className="text-[11px] text-amber-200/60">
            Anomali volume di atas rata-rata 20H
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Emiten Menguat (Hijau)</span>
            <Activity className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-emerald-400">
            {greenCount}
          </div>
          <div className="text-[11px] text-slate-500">
            Dari {baseList.length} emiten dipantau
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#111827] p-3.5">
          <div className="text-[11px] text-slate-400">Update Harga & Volume Live</div>
          <button
            onClick={onSyncScalping}
            disabled={syncing}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-orange-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-orange-500 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Menyinkronkan..." : "Sync Live Radar Scalping"}
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-800 bg-[#111827] p-3.5">
        <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-xs">
          <button
            onClick={() => setScope("watchlist")}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              scope === "watchlist"
                ? "bg-orange-600 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Watchlist Scalping Excel
          </button>
          <button
            onClick={() => setScope("all-live")}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              scope === "all-live"
                ? "bg-orange-600 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Semua Live IDX
          </button>
        </div>

        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode / nama / underwriter (YP, CC, RF, II)..."
            className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-orange-500"
          />
        </div>

        <select
          value={priceBand}
          onChange={(e) => setPriceBand(e.target.value as typeof priceBand)}
          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-200 outline-none"
        >
          <option value="all">Semua Harga</option>
          <option value="50-200">Rp 50 – 200</option>
          <option value="50-500">Rp 50 – 500</option>
          <option value="500+">&gt; Rp 500</option>
        </select>

        <select
          value={minRvol}
          onChange={(e) => setMinRvol(Number(e.target.value))}
          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-200 outline-none"
        >
          <option value={0}>Semua RVOL</option>
          <option value={1.2}>RVOL ≥ 1.2x</option>
          <option value={1.5}>RVOL ≥ 1.5x</option>
          <option value={2.0}>RVOL ≥ 2.0x</option>
        </select>

        <select
          value={maxFloat ?? ""}
          onChange={(e) =>
            setMaxFloat(e.target.value === "" ? null : Number(e.target.value))
          }
          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-200 outline-none"
        >
          <option value="">Free Float (Semua)</option>
          <option value="25">Masyarakat ≤ 25%</option>
          <option value="40">Masyarakat ≤ 40%</option>
          <option value="55">Masyarakat ≤ 55%</option>
        </select>

        <form onSubmit={handleAddTicker} className="flex items-center gap-1.5">
          <input
            type="text"
            maxLength={4}
            value={addTicker}
            onChange={(e) => setAddTicker(e.target.value.toUpperCase())}
            placeholder="+ Ticker"
            className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono text-xs uppercase text-white placeholder-slate-500 outline-none focus:border-orange-500"
          />
          <button
            type="submit"
            className="flex items-center gap-1 rounded-lg border border-orange-500/40 bg-orange-500/15 px-2.5 py-2 text-xs font-semibold text-orange-300 hover:bg-orange-500/25"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>

      {/* Scalping Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#111827]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0d1424] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="px-3 py-3">Emiten</th>
                <th className="px-3 py-3 text-right">Harga & %</th>
                <th className="px-3 py-3 text-center">Sparkline 60H</th>
                <th className="px-3 py-3 text-right">Volume / Avg</th>
                <th className="px-3 py-3 text-right">RVOL</th>
                <th className="px-3 py-3 text-right">Value Transaksi</th>
                <th className="px-3 py-3 text-right">Range Harian</th>
                <th className="px-3 py-3 text-center">Underwriter</th>
                <th className="px-3 py-3 text-right">Masyarakat</th>
                <th className="px-3 py-3 text-right">Sinyal</th>
                <th className="w-10 px-3 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((s) => {
                const m = s.metrics;
                return (
                  <tr
                    key={s.ticker}
                    onClick={() => onSelectStock(s)}
                    className="cursor-pointer transition hover:bg-slate-800/50"
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-sm font-bold text-white">
                          {s.ticker}
                        </span>
                        {m.dataFreshness === "live" ? (
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        ) : (
                          <span
                            title="Masih data seed Excel 2023, klik Sync Live"
                            className="rounded bg-slate-800 px-1 text-[9px] text-slate-400"
                          >
                            seed
                          </span>
                        )}
                      </div>
                      <div className="max-w-[170px] truncate text-[11px] text-slate-400">
                        {s.name}
                      </div>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      <div className="font-semibold text-white">
                        {m.price ? m.price.toLocaleString("id-ID") : "—"}
                      </div>
                      {m.changePercent !== null && (
                        <div
                          className={`text-[10px] font-semibold ${
                            m.changePercent > 0
                              ? "text-emerald-400"
                              : m.changePercent < 0
                              ? "text-rose-400"
                              : "text-slate-400"
                          }`}
                        >
                          {m.changePercent >= 0 ? "+" : ""}
                          {m.changePercent.toFixed(2)}%
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-2.5">
                      <div className="flex justify-center">
                        <Sparkline data={s.live?.sparkline || []} width={80} height={24} />
                      </div>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      <div className="text-slate-200">{formatNumberCompact(m.volume)}</div>
                      <div className="text-[10px] text-slate-500">
                        avg {formatNumberCompact(m.avgVolume)}
                      </div>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {m.rvol !== null ? (
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 font-bold ${
                            m.rvol >= 2.0
                              ? "bg-amber-500/25 text-amber-300 ring-1 ring-amber-500/40"
                              : m.rvol >= 1.5
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "text-slate-300"
                          }`}
                        >
                          {m.rvol.toFixed(2)}x
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {formatIdrCompact(m.valueTradedIdr)}
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {m.intradayRangePct !== null ? `${m.intradayRangePct.toFixed(2)}%` : "—"}
                    </td>

                    <td className="px-3 py-2.5 text-center">
                      {s.underwriter ? (
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-cyan-300">
                          {s.underwriter}
                        </span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {s.freeFloatPct !== null ? `${s.freeFloatPct.toFixed(1)}%` : "—"}
                    </td>

                    <td className="px-3 py-2.5 text-right">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          m.scalpingTag === "Volume Breakout"
                            ? "bg-amber-500/20 text-amber-300"
                            : m.scalpingTag === "Momentum Aktif"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : m.scalpingTag === "Small-Cap Liquid"
                            ? "bg-cyan-500/20 text-cyan-300"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {m.scalpingTag}
                      </span>
                    </td>

                    <td
                      className="px-3 py-2.5 text-right"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleScalping(s.ticker);
                      }}
                    >
                      {s.inScalpingWatchlist && (
                        <button
                          title="Keluarkan dari Radar Scalping"
                          className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-4 py-12 text-center text-slate-400">
                    Tidak ada emiten scalping yang sesuai filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
