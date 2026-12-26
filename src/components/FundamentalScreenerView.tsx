"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bookmark,
  Download,
  Filter,
  RotateCcw,
  Search,
} from "lucide-react";
import {
  DEFAULT_FILTERS,
  SCREENER_PRESETS,
  filterStocks,
  formatIdrCompact,
  matchesPreset,
} from "@/lib/screener-engine";
import type { EnrichedStock, ScreenerFilters, ScreenerPresetId } from "@/lib/types";
import { Sparkline } from "./Sparkline";

interface FundamentalScreenerViewProps {
  stocks: EnrichedStock[];
  sectors: string[];
  boards: string[];
  indices: string[];
  watchlistSet: Set<string>;
  onSelectStock: (stock: EnrichedStock) => void;
  onToggleWatchlist: (ticker: string) => void;
}

type SortKey =
  | "ticker"
  | "price"
  | "changePercent"
  | "pbv"
  | "per"
  | "perxPbv"
  | "marginOfSafetyPct"
  | "roe"
  | "der"
  | "dividendYield"
  | "healthScore"
  | "marketCap";

function fmt(v: number | null | undefined, d = 2, suffix = "") {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${v.toFixed(d)}${suffix}`;
}

export function FundamentalScreenerView({
  stocks,
  sectors,
  boards,
  indices,
  watchlistSet,
  onSelectStock,
  onToggleWatchlist,
}: FundamentalScreenerViewProps) {
  const [filters, setFilters] = useState<ScreenerFilters>({
    ...DEFAULT_FILTERS,
    onlyWithFundamentals: true,
  });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("healthScore");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [pageSize, setPageSize] = useState(50);

  const presetCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of SCREENER_PRESETS) {
      counts[p.id] = stocks.filter((s) => matchesPreset(s, p.id)).length;
    }
    return counts;
  }, [stocks]);

  const filtered = useMemo(() => {
    const list = filterStocks(stocks, filters);
    return [...list].sort((a, b) => {
      if (sortKey === "ticker") {
        return sortDir === "asc"
          ? a.ticker.localeCompare(b.ticker)
          : b.ticker.localeCompare(a.ticker);
      }
      const av = a.metrics[sortKey];
      const bv = b.metrics[sortKey];
      const aNull = av === null || av === undefined || !Number.isFinite(av);
      const bNull = bv === null || bv === undefined || !Number.isFinite(bv);
      if (aNull && bNull) return 0;
      if (aNull) return 1;
      if (bNull) return -1;
      return sortDir === "asc" ? (av as number) - (bv as number) : (bv as number) - (av as number);
    });
  }, [stocks, filters, sortKey, sortDir]);

  const visible = filtered.slice(0, pageSize);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "pbv" || key === "per" || key === "der" || key === "perxPbv" ? "asc" : "desc");
    }
  };

  const applyPreset = (id: ScreenerPresetId) => {
    setFilters((prev) => ({
      ...prev,
      preset: id,
      onlyWithFundamentals: id === "all" ? prev.onlyWithFundamentals : false,
    }));
  };

  const handleExportCsv = () => {
    const headers = [
      "Ticker",
      "Nama",
      "Sektor",
      "Papan",
      "Harga",
      "Chg%",
      "PBV",
      "PER",
      "PERxPBV",
      "GrahamFairValue",
      "MoS%",
      "ROE%",
      "ROA%",
      "NPM%",
      "DER%",
      "DivYield%",
      "HealthScore",
      "Status",
      "Source",
    ];
    const rows = filtered.map((s) => {
      const m = s.metrics;
      return [
        s.ticker,
        `"${s.name.replace(/"/g, '""')}"`,
        `"${s.sector}"`,
        s.board,
        m.price ?? "",
        m.changePercent ?? "",
        m.pbv?.toFixed(2) ?? "",
        m.per?.toFixed(2) ?? "",
        m.perxPbv?.toFixed(2) ?? "",
        m.grahamFairValue ? Math.round(m.grahamFairValue) : "",
        m.marginOfSafetyPct?.toFixed(1) ?? "",
        m.roe?.toFixed(2) ?? "",
        m.roa?.toFixed(2) ?? "",
        m.npm?.toFixed(2) ?? "",
        m.der?.toFixed(1) ?? "",
        m.dividendYield?.toFixed(2) ?? "",
        m.healthScore,
        m.valuationStatus,
        m.dataFreshness,
      ].join(",");
    });
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `idx-screener-${filters.preset}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ArrowUpDown className="h-3 w-3 opacity-35" />;
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-emerald-400" />
    ) : (
      <ArrowDown className="h-3 w-3 text-emerald-400" />
    );
  };

  return (
    <div className="space-y-4">
      {/* Strategy Presets Row */}
      <div className="flex flex-wrap gap-2">
        {SCREENER_PRESETS.map((p) => {
          const active = filters.preset === p.id;
          return (
            <button
              key={p.id}
              onClick={() => applyPreset(p.id)}
              title={`${p.shortDesc} (${p.sourceNote})`}
              className={`group flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-200 shadow-sm shadow-emerald-950"
                  : "border-slate-800 bg-[#111827] text-slate-300 hover:border-slate-700 hover:text-white"
              }`}
            >
              <span>{p.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                  active
                    ? "bg-emerald-500/30 text-emerald-100"
                    : "bg-slate-800 text-slate-400"
                }`}
              >
                {presetCounts[p.id] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Search & Quick Controls */}
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="Cari kode (BBCA, DSNG, ADRO), nama emiten, atau sektor..."
              className="w-full rounded-lg border border-slate-700/80 bg-slate-900/90 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500"
            />
          </div>

          <select
            value={filters.sector}
            onChange={(e) => setFilters({ ...filters, sector: e.target.value })}
            className="rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs text-slate-200 outline-none focus:border-emerald-500"
          >
            <option value="ALL">Semua Sektor</option>
            {sectors.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={filters.index}
            onChange={(e) => setFilters({ ...filters, index: e.target.value })}
            className="rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs text-slate-200 outline-none focus:border-emerald-500"
          >
            <option value="ALL">Semua Indeks</option>
            {indices.map((idx) => (
              <option key={idx} value={idx}>
                {idx}
              </option>
            ))}
          </select>

          <select
            value={filters.board}
            onChange={(e) => setFilters({ ...filters, board: e.target.value })}
            className="rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs text-slate-200 outline-none focus:border-emerald-500"
          >
            <option value="ALL">Semua Papan</option>
            {boards.map((b) => (
              <option key={b} value={b}>
                Papan {b}
              </option>
            ))}
          </select>

          <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={filters.onlyLive}
              onChange={(e) => setFilters({ ...filters, onlyLive: e.target.checked })}
              className="accent-emerald-500"
            />
            Hanya Live
          </label>

          <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={filters.onlyWithFundamentals}
              onChange={(e) =>
                setFilters({ ...filters, onlyWithFundamentals: e.target.checked })
              }
              className="accent-emerald-500"
            />
            Ada Rasio
          </label>

          <button
            onClick={() => setShowAdvanced((s) => !s)}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
              showAdvanced
                ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-200"
                : "border-slate-700 bg-slate-800 text-slate-300 hover:text-white"
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            Filter Rasio
          </button>

          <button
            onClick={() => setFilters({ ...DEFAULT_FILTERS, onlyWithFundamentals: true })}
            title="Reset semua filter"
            className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-400 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
          >
            <Download className="h-3.5 w-3.5" />
            CSV ({filtered.length})
          </button>
        </div>

        {/* Advanced Numeric Thresholds */}
        {showAdvanced && (
          <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-slate-800 pt-3 sm:grid-cols-4 lg:grid-cols-7">
            {(
              [
                { label: "Max PBV (x)", key: "maxPbv", placeholder: "1.5" },
                { label: "Max PER (x)", key: "maxPer", placeholder: "10" },
                { label: "Max PER×PBV", key: "maxPerxPbv", placeholder: "22.5" },
                { label: "Min ROE (%)", key: "minRoe", placeholder: "10" },
                { label: "Max DER (%)", key: "maxDer", placeholder: "100" },
                { label: "Min Div Yield (%)", key: "minDivYield", placeholder: "4" },
                { label: "Min MoS (%)", key: "minMos", placeholder: "20" },
              ] as const
            ).map((field) => (
              <div key={field.key}>
                <label className="mb-1 block text-[10px] font-medium text-slate-400">
                  {field.label}
                </label>
                <input
                  type="number"
                  step="0.1"
                  placeholder={field.placeholder}
                  value={filters[field.key] ?? ""}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      [field.key]: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                  className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:border-cyan-400"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Results Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#111827]">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5 text-xs text-slate-400">
          <span>
            Menampilkan <strong className="text-white">{visible.length}</strong> dari{" "}
            <strong className="text-white">{filtered.length}</strong> emiten cocok
          </span>
          <span className="text-[11px] text-slate-500">
            Klik baris emiten untuk membuka Analisa Lengkap + Kalkulator Harga Wajar
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0d1424] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="w-8 px-3 py-3"></th>
                <th
                  onClick={() => toggleSort("ticker")}
                  className="cursor-pointer px-3 py-3 hover:text-white"
                >
                  <div className="flex items-center gap-1">
                    Emiten <SortIcon col="ticker" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort("price")}
                  className="cursor-pointer px-3 py-3 text-right hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    Harga <SortIcon col="price" />
                  </div>
                </th>
                <th className="px-3 py-3 text-center">Tren 60H</th>
                <th
                  onClick={() => toggleSort("pbv")}
                  className="cursor-pointer px-3 py-3 text-right hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    PBV <SortIcon col="pbv" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort("per")}
                  className="cursor-pointer px-3 py-3 text-right hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    PER <SortIcon col="per" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort("perxPbv")}
                  className="cursor-pointer px-3 py-3 text-right hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    PER×PBV <SortIcon col="perxPbv" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort("marginOfSafetyPct")}
                  className="cursor-pointer px-3 py-3 text-right hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    Wajar / MoS <SortIcon col="marginOfSafetyPct" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort("roe")}
                  className="cursor-pointer px-3 py-3 text-right hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    ROE <SortIcon col="roe" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort("der")}
                  className="cursor-pointer px-3 py-3 text-right hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    DER <SortIcon col="der" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort("dividendYield")}
                  className="cursor-pointer px-3 py-3 text-right hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    Div Yield <SortIcon col="dividendYield" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort("healthScore")}
                  className="cursor-pointer px-3 py-3 text-right hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    Skor <SortIcon col="healthScore" />
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {visible.map((s) => {
                const m = s.metrics;
                const starred = watchlistSet.has(s.ticker);
                return (
                  <tr
                    key={s.ticker}
                    onClick={() => onSelectStock(s)}
                    className="cursor-pointer transition hover:bg-slate-800/50"
                  >
                    <td
                      className="px-3 py-2.5"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleWatchlist(s.ticker);
                      }}
                    >
                      <Bookmark
                        className={`h-3.5 w-3.5 transition ${
                          starred
                            ? "text-amber-400"
                            : "text-slate-600 hover:text-slate-300"
                        }`}
                        fill={starred ? "currentColor" : "none"}
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-sm font-bold text-white">
                          {s.ticker}
                        </span>
                        {m.dataFreshness === "live" && (
                          <span
                            title="Data Live Yahoo Finance"
                            className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                          />
                        )}
                        {s.indices.includes("LQ45") && (
                          <span className="rounded bg-cyan-500/15 px-1 py-0.5 text-[9px] font-semibold text-cyan-300">
                            LQ45
                          </span>
                        )}
                      </div>
                      <div className="max-w-[190px] truncate text-[11px] text-slate-400">
                        {s.name}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {s.sector} · {formatIdrCompact(m.marketCap)}
                      </div>
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      <div className="font-semibold text-white">
                        {m.price ? m.price.toLocaleString("id-ID") : "—"}
                      </div>
                      {m.changePercent !== null && (
                        <div
                          className={`text-[10px] font-semibold ${
                            m.changePercent >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {m.changePercent >= 0 ? "+" : ""}
                          {m.changePercent.toFixed(2)}%
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-2.5">
                      <div className="flex justify-center">
                        <Sparkline data={s.live?.sparkline || []} width={76} height={24} />
                      </div>
                    </td>

                    <td
                      className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                        m.pbv !== null && m.pbv > 0 && m.pbv < 1
                          ? "font-semibold text-emerald-400"
                          : m.pbv !== null && m.pbv <= 1.5
                          ? "text-cyan-300"
                          : "text-slate-300"
                      }`}
                    >
                      {fmt(m.pbv, 2, "x")}
                    </td>

                    <td
                      className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                        m.per !== null && m.per > 0 && m.per < 10
                          ? "font-semibold text-emerald-400"
                          : m.per !== null && m.per < 0
                          ? "text-rose-400"
                          : "text-slate-300"
                      }`}
                    >
                      {fmt(m.per, 1, "x")}
                    </td>

                    <td
                      className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                        m.perxPbv !== null && m.perxPbv < 22.5
                          ? "font-semibold text-emerald-400"
                          : "text-slate-300"
                      }`}
                    >
                      {fmt(m.perxPbv, 1)}
                    </td>

                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      <div className="text-slate-200">
                        {m.grahamFairValue
                          ? Math.round(m.grahamFairValue).toLocaleString("id-ID")
                          : "—"}
                      </div>
                      {m.marginOfSafetyPct !== null && (
                        <div
                          className={`text-[10px] font-semibold ${
                            m.marginOfSafetyPct >= 20
                              ? "text-emerald-400"
                              : m.marginOfSafetyPct >= 0
                              ? "text-amber-300"
                              : "text-rose-400"
                          }`}
                        >
                          {m.marginOfSafetyPct >= 0 ? "+" : ""}
                          {m.marginOfSafetyPct.toFixed(0)}%
                        </div>
                      )}
                    </td>

                    <td
                      className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                        m.roe !== null && m.roe >= 15
                          ? "font-semibold text-emerald-400"
                          : m.roe !== null && m.roe >= 10
                          ? "text-cyan-300"
                          : "text-slate-300"
                      }`}
                    >
                      {fmt(m.roe, 1, "%")}
                    </td>

                    <td
                      className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                        m.der !== null && m.der < 100
                          ? "text-slate-200"
                          : m.der !== null && m.der >= 150
                          ? "text-rose-400"
                          : "text-amber-300"
                      }`}
                    >
                      {fmt(m.der, 0, "%")}
                    </td>

                    <td
                      className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                        m.dividendYield !== null && m.dividendYield >= 4
                          ? "font-semibold text-amber-300"
                          : "text-slate-300"
                      }`}
                    >
                      {fmt(m.dividendYield, 2, "%")}
                    </td>

                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex flex-col items-end gap-1">
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                            m.healthScore >= 75
                              ? "bg-emerald-500/20 text-emerald-300"
                              : m.healthScore >= 50
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {m.healthScore}
                        </span>
                        <span className="text-[9px] text-slate-500">
                          {m.valuationStatus}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {visible.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-4 py-12 text-center text-slate-400">
                    Tidak ada emiten yang cocok dengan kombinasi filter saat ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > pageSize && (
          <div className="border-t border-slate-800 bg-[#0d1424] p-3 text-center">
            <button
              onClick={() => setPageSize((p) => p + 50)}
              className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              Muat 50 Emiten Lagi ({filtered.length - pageSize} tersisa)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
