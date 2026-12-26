"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bookmark,
  CheckCircle2,
  Flame,
  RefreshCw,
  Save,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatIdrCompact, formatNumberCompact } from "@/lib/screener-engine";
import type { EnrichedStock } from "@/lib/types";

interface StockDetailDrawerProps {
  stock: EnrichedStock | null;
  note: string;
  inWatchlist: boolean;
  onClose: () => void;
  onStockUpdated: (stock: EnrichedStock) => void;
  onToggleWatchlist: (ticker: string) => void;
  onToggleScalping: (ticker: string) => void;
  onSaveNote: (ticker: string, note: string) => Promise<void>;
  onSaveScalpingMeta: (
    ticker: string,
    underwriter: string,
    freeFloatPct: number | null
  ) => Promise<void>;
}

function fmtNum(v: number | null | undefined, digits = 2, suffix = ""): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${v.toFixed(digits)}${suffix}`;
}

export function StockDetailDrawer({
  stock,
  note,
  inWatchlist,
  onClose,
  onStockUpdated,
  onToggleWatchlist,
  onToggleScalping,
  onSaveNote,
  onSaveScalpingMeta,
}: StockDetailDrawerProps) {
  const [tab, setTab] = useState<"overview" | "financials" | "notes">("overview");
  const [refreshing, setRefreshing] = useState(false);
  const [noteDraft, setNoteDraft] = useState(note);
  const [uwDraft, setUwDraft] = useState(stock?.underwriter || "");
  const [ffDraft, setFfDraft] = useState(
    stock?.freeFloatPct !== null && stock?.freeFloatPct !== undefined
      ? String(stock.freeFloatPct)
      : ""
  );
  const [saving, setSaving] = useState(false);

  // Interactive fair value simulator sliders
  const [targetPbv, setTargetPbv] = useState(1.2);
  const [targetPer, setTargetPer] = useState(10);

  useEffect(() => {
    setNoteDraft(note);
    setUwDraft(stock?.underwriter || "");
    setFfDraft(
      stock?.freeFloatPct !== null && stock?.freeFloatPct !== undefined
        ? String(stock.freeFloatPct)
        : ""
    );
    setTab("overview");
  }, [stock?.ticker, note, stock?.underwriter, stock?.freeFloatPct]);

  // Auto-fetch live quote if stock hasn't been live-synced yet
  useEffect(() => {
    if (!stock || stock.metrics.dataFreshness === "live") return;
    let cancelled = false;
    setRefreshing(true);
    fetch(`/api/stocks/${stock.ticker}?refresh=1`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d.stock) onStockUpdated(d.stock);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setRefreshing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [stock?.ticker]);

  const handleManualRefresh = async () => {
    if (!stock) return;
    setRefreshing(true);
    try {
      const res = await fetch(`/api/stocks/${stock.ticker}?refresh=1`);
      const data = await res.json();
      if (data.stock) onStockUpdated(data.stock);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSaveAllNotes = async () => {
    if (!stock) return;
    setSaving(true);
    try {
      await onSaveNote(stock.ticker, noteDraft);
      const parsedFf = ffDraft.trim() ? Number(ffDraft) : null;
      await onSaveScalpingMeta(
        stock.ticker,
        uwDraft,
        parsedFf !== null && Number.isFinite(parsedFf) ? parsedFf : null
      );
    } finally {
      setSaving(false);
    }
  };

  const priceChartData = useMemo(() => {
    if (!stock?.live?.sparkline?.length) return [];
    const dates = stock.live.historyDates || [];
    return stock.live.sparkline.map((close, i) => ({
      date: dates[i] ? dates[i].slice(5) : `H-${stock.live!.sparkline.length - i}`,
      close,
    }));
  }, [stock]);

  const finChartData = useMemo(() => {
    if (!stock?.history?.length) return [];
    return stock.history
      .filter((h) => h.revenue !== null || h.netIncome !== null || h.assets !== null)
      .map((h) => ({
        year: String(h.year),
        pendapatan: h.revenue ? Number((h.revenue / 1e9).toFixed(1)) : 0,
        laba: h.netIncome ? Number((h.netIncome / 1e9).toFixed(1)) : 0,
        aset: h.assets ? Number((h.assets / 1e9).toFixed(1)) : 0,
        liabilitas: h.liabilities ? Number((h.liabilities / 1e9).toFixed(1)) : 0,
        ekuitas: h.equity ? Number((h.equity / 1e9).toFixed(1)) : 0,
      }));
  }, [stock]);

  const divChartData = useMemo(() => {
    if (!stock?.history?.length) return [];
    return stock.history
      .filter((h) => h.dividendPerShare !== null && h.dividendPerShare > 0)
      .map((h) => ({
        year: String(h.year),
        dividen: h.dividendPerShare,
        yieldPct:
          h.closePrice && h.closePrice > 0 && h.dividendPerShare
            ? Number(((h.dividendPerShare / h.closePrice) * 100).toFixed(2))
            : null,
      }));
  }, [stock]);

  if (!stock) return null;

  const m = stock.metrics;
  const customPbvFair = m.bvps && m.bvps > 0 ? m.bvps * targetPbv : null;
  const customPerFair = m.eps && m.eps > 0 ? m.eps * targetPer : null;
  const customPbvUpside =
    customPbvFair && m.price ? ((customPbvFair - m.price) / m.price) * 100 : null;
  const customPerUpside =
    customPerFair && m.price ? ((customPerFair - m.price) / m.price) * 100 : null;

  const checklistItems = [
    {
      label: "PBV < 1.0x",
      value: fmtNum(m.pbv, 2, "x"),
      ideal: "< 1.0x",
      ok: m.pbv !== null && m.pbv > 0 && m.pbv < 1.0,
      hasData: m.pbv !== null,
    },
    {
      label: "PER < 10x (Positif)",
      value: fmtNum(m.per, 2, "x"),
      ideal: "0 < PER < 10x",
      ok: m.per !== null && m.per > 0 && m.per < 10,
      hasData: m.per !== null,
    },
    {
      label: "PER × PBV (Graham)",
      value: fmtNum(m.perxPbv, 2),
      ideal: "< 22.5",
      ok: m.perxPbv !== null && m.perxPbv < 22.5,
      hasData: m.perxPbv !== null,
    },
    {
      label: "PSR (Price / Sales)",
      value: fmtNum(m.psr, 2, "x"),
      ideal: "< 1.0x",
      ok: m.psr !== null && m.psr > 0 && m.psr < 1.0,
      hasData: m.psr !== null,
    },
    {
      label: "ROE",
      value: fmtNum(m.roe, 2, "%"),
      ideal: "> 10%",
      ok: m.roe !== null && m.roe >= 10,
      hasData: m.roe !== null,
    },
    {
      label: "ROA",
      value: fmtNum(m.roa, 2, "%"),
      ideal: "> 6%",
      ok: m.roa !== null && m.roa >= 6,
      hasData: m.roa !== null,
    },
    {
      label: "Net Profit Margin",
      value: fmtNum(m.npm, 2, "%"),
      ideal: "> 10%",
      ok: m.npm !== null && m.npm >= 10,
      hasData: m.npm !== null,
    },
    {
      label: "Debt / Equity (DER)",
      value: fmtNum(m.der, 1, "%"),
      ideal: "< 100%",
      ok: m.der !== null && m.der >= 0 && m.der < 100,
      hasData: m.der !== null,
    },
    {
      label: "Current Ratio",
      value: fmtNum(m.currentRatio, 1, "%"),
      ideal: "> 100%",
      ok: m.currentRatio !== null && m.currentRatio >= 100,
      hasData: m.currentRatio !== null,
    },
    {
      label: "Quick Ratio",
      value: fmtNum(m.quickRatio, 1, "%"),
      ideal: "> 100%",
      ok: m.quickRatio !== null && m.quickRatio >= 100,
      hasData: m.quickRatio !== null,
    },
    {
      label: "Cash Ratio",
      value: fmtNum(m.cashRatio, 1, "%"),
      ideal: ">= 20%",
      ok: m.cashRatio !== null && m.cashRatio >= 20,
      hasData: m.cashRatio !== null,
    },
    {
      label: "Dividend Payout (DPR)",
      value: fmtNum(m.dpr, 1, "%"),
      ideal: "10% – 70%",
      ok: m.dpr !== null && m.dpr >= 10 && m.dpr <= 70,
      hasData: m.dpr !== null,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="relative flex h-full w-full max-w-4xl flex-col border-l border-slate-800 bg-[#0b1120] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 bg-[#0f172a] px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-2xl font-bold tracking-tight text-white">
                {stock.ticker}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-300">
                {stock.sector}
              </span>
              <span className="rounded bg-slate-800/80 px-2 py-0.5 text-xs text-slate-400">
                Papan {stock.board}
              </span>
              {stock.indices.map((idx) => (
                <span
                  key={idx}
                  className="rounded bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-300"
                >
                  {idx}
                </span>
              ))}
              {m.dataFreshness === "live" ? (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                  ● Live Yahoo
                </span>
              ) : (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                  ● Seed Excel
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-400">{stock.name}</p>
            {stock.strategies.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {stock.strategies.map((st) => (
                  <span
                    key={st}
                    className="rounded border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] text-violet-300"
                  >
                    ★ {st}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="mr-3 text-right">
              <div className="font-mono text-2xl font-bold tabular-nums text-white">
                {m.price ? `Rp ${m.price.toLocaleString("id-ID")}` : "—"}
              </div>
              {m.changePercent !== null && (
                <div
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    m.changePercent >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {m.change !== null && m.change >= 0 ? "+" : ""}
                  {m.change?.toLocaleString("id-ID")} ({m.changePercent >= 0 ? "+" : ""}
                  {m.changePercent.toFixed(2)}%)
                </div>
              )}
            </div>

            <button
              onClick={handleManualRefresh}
              disabled={refreshing}
              title="Refresh harga & fundamental live dari Yahoo Finance"
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Sync
            </button>

            <button
              onClick={() => onToggleWatchlist(stock.ticker)}
              title="Simpan ke Watchlist Pribadi"
              className={`rounded-lg border p-2 transition ${
                inWatchlist
                  ? "border-amber-500/50 bg-amber-500/20 text-amber-300"
                  : "border-slate-700 bg-slate-800 text-slate-400 hover:text-white"
              }`}
            >
              <Bookmark className="h-4 w-4" fill={inWatchlist ? "currentColor" : "none"} />
            </button>

            <button
              onClick={() => onToggleScalping(stock.ticker)}
              title="Masukkan / Keluarkan dari Radar Scalping"
              className={`rounded-lg border p-2 transition ${
                stock.inScalpingWatchlist
                  ? "border-orange-500/50 bg-orange-500/20 text-orange-300"
                  : "border-slate-700 bg-slate-800 text-slate-400 hover:text-white"
              }`}
            >
              <Flame className="h-4 w-4" />
            </button>

            <button
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-400 transition hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Sub Tabs */}
        <div className="flex gap-1 border-b border-slate-800 bg-[#0d1424] px-6 pt-2">
          {[
            { id: "overview", label: "Valuasi & Checklist" },
            { id: "financials", label: "Histori Lapkeu & Dividen" },
            { id: "notes", label: "Catatan & Info Scalping" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`border-b-2 px-4 py-2 text-xs font-semibold transition ${
                tab === t.id
                  ? "border-emerald-400 text-emerald-300"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === "overview" && (
            <div className="space-y-6">
              {/* Top Valuation Summary Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5">
                  <div className="text-[11px] text-slate-400">Harga Wajar (Graham)</div>
                  <div className="mt-1 font-mono text-lg font-bold text-cyan-300">
                    {m.grahamFairValue
                      ? `Rp ${Math.round(m.grahamFairValue).toLocaleString("id-ID")}`
                      : "—"}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    √(22.5 × BVPS × EPS)
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5">
                  <div className="text-[11px] text-slate-400">Margin of Safety</div>
                  <div
                    className={`mt-1 font-mono text-lg font-bold ${
                      m.marginOfSafetyPct !== null && m.marginOfSafetyPct >= 20
                        ? "text-emerald-400"
                        : m.marginOfSafetyPct !== null && m.marginOfSafetyPct < 0
                        ? "text-rose-400"
                        : "text-amber-300"
                    }`}
                  >
                    {m.marginOfSafetyPct !== null
                      ? `${m.marginOfSafetyPct >= 0 ? "+" : ""}${m.marginOfSafetyPct.toFixed(1)}%`
                      : "—"}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Status: {m.valuationStatus}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5">
                  <div className="text-[11px] text-slate-400">Fundamental Score</div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-lg font-bold text-white">
                      {m.healthScore}/100
                    </span>
                    <span className="text-[11px] text-emerald-400">
                      {m.passedRules.length} lulus
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full ${
                        m.healthScore >= 70
                          ? "bg-emerald-500"
                          : m.healthScore >= 45
                          ? "bg-amber-500"
                          : "bg-rose-500"
                      }`}
                      style={{ width: `${m.healthScore}%` }}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5">
                  <div className="text-[11px] text-slate-400">Market Cap & RVOL</div>
                  <div className="mt-1 font-mono text-base font-bold text-white">
                    {formatIdrCompact(m.marketCap)}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                    RVOL:{" "}
                    <span
                      className={
                        m.rvol && m.rvol >= 1.5
                          ? "font-bold text-amber-300"
                          : "text-slate-300"
                      }
                    >
                      {m.rvol ? `${m.rvol.toFixed(2)}x` : "—"}
                    </span>{" "}
                    · Vol {formatNumberCompact(m.volume)}
                  </div>
                </div>
              </div>

              {/* 6-Month Price Chart */}
              {priceChartData.length > 1 && (
                <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                      <TrendingUp className="h-4 w-4 text-emerald-400" />
                      Tren Harga Saham (60 Hari Bursa Terakhir)
                    </h3>
                    <span className="font-mono text-[11px] text-slate-400">
                      52W Low: {stock.live?.fiftyTwoWeekLow?.toLocaleString("id-ID") ?? "—"} · 52W High:{" "}
                      {stock.live?.fiftyTwoWeekHigh?.toLocaleString("id-ID") ?? "—"}
                    </span>
                  </div>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={priceChartData}>
                        <defs>
                          <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis
                          dataKey="date"
                          tick={{ fill: "#64748b", fontSize: 10 }}
                          minTickGap={24}
                        />
                        <YAxis
                          domain={["auto", "auto"]}
                          tick={{ fill: "#64748b", fontSize: 10 }}
                          width={55}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0f172a",
                            borderColor: "#334155",
                            borderRadius: 8,
                            fontSize: 12,
                          }}
                          formatter={(val) => [`Rp ${Number(val).toLocaleString("id-ID")}`, "Close"]}
                        />
                        <Area
                          type="monotone"
                          dataKey="close"
                          stroke="#10b981"
                          strokeWidth={2}
                          fill="url(#priceFill)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Checklist Rasio Pribadi */}
              <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <Activity className="h-4 w-4 text-cyan-400" />
                  Checklist Fundamental & Solvabilitas (Standar Analisa Saham.xlsx)
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {checklistItems.map((item) => (
                    <div
                      key={item.label}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                        !item.hasData
                          ? "border-slate-800 bg-slate-900/40"
                          : item.ok
                          ? "border-emerald-500/25 bg-emerald-500/5"
                          : "border-rose-500/20 bg-rose-500/5"
                      }`}
                    >
                      <div>
                        <div className="text-xs font-medium text-slate-200">{item.label}</div>
                        <div className="text-[10px] text-slate-500">Ideal: {item.ideal}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold tabular-nums text-white">
                          {item.value}
                        </span>
                        {item.hasData ? (
                          item.ok ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <XCircle className="h-4 w-4 text-rose-400" />
                          )
                        ) : (
                          <span className="text-[10px] text-slate-600">N/A</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive Fair Value Simulator */}
              <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Simulator Harga Wajar (Custom PBV & PER)
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">
                        Target PBV (BVPS: {m.bvps ? `Rp ${m.bvps.toFixed(0)}` : "—"})
                      </span>
                      <span className="font-mono font-bold text-cyan-300">
                        {targetPbv.toFixed(1)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={4.0}
                      step={0.1}
                      value={targetPbv}
                      onChange={(e) => setTargetPbv(Number(e.target.value))}
                      className="mt-2 w-full accent-cyan-400"
                    />
                    <div className="mt-2 flex items-baseline justify-between">
                      <span className="font-mono text-base font-bold text-white">
                        {customPbvFair
                          ? `Rp ${Math.round(customPbvFair).toLocaleString("id-ID")}`
                          : "—"}
                      </span>
                      {customPbvUpside !== null && (
                        <span
                          className={`font-mono text-xs font-semibold ${
                            customPbvUpside >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {customPbvUpside >= 0 ? "+" : ""}
                          {customPbvUpside.toFixed(1)}% upside
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">
                        Target PER (EPS: {m.eps ? `Rp ${m.eps.toFixed(1)}` : "—"})
                      </span>
                      <span className="font-mono font-bold text-emerald-300">
                        {targetPer}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={25}
                      step={1}
                      value={targetPer}
                      onChange={(e) => setTargetPer(Number(e.target.value))}
                      className="mt-2 w-full accent-emerald-400"
                    />
                    <div className="mt-2 flex items-baseline justify-between">
                      <span className="font-mono text-base font-bold text-white">
                        {customPerFair
                          ? `Rp ${Math.round(customPerFair).toLocaleString("id-ID")}`
                          : "—"}
                      </span>
                      {customPerUpside !== null && (
                        <span
                          className={`font-mono text-xs font-semibold ${
                            customPerUpside >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {customPerUpside >= 0 ? "+" : ""}
                          {customPerUpside.toFixed(1)}% upside
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === "financials" && (
            <div className="space-y-6">
              {finChartData.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-[#111827] p-8 text-center text-sm text-slate-400">
                  Belum ada data laporan keuangan historis 2016–2022 di{" "}
                  <code className="text-slate-200">Analisa Saham.xlsx</code> untuk{" "}
                  <span className="font-mono font-bold text-white">{stock.ticker}</span>.
                  <br />
                  Rasio TTM terkini tetap tersedia di tab Valuasi & Checklist saat data live di-sync.
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Pendapatan & Laba Bersih Tahunan (Rp Miliar)
                    </h3>
                    <div className="h-60 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={finChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey="year" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                          <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#0f172a",
                              borderColor: "#334155",
                              borderRadius: 8,
                              fontSize: 12,
                            }}
                          />
                          <Legend />
                          <Bar dataKey="pendapatan" name="Pendapatan (M)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="laba" name="Laba Bersih (M)" fill="#10b981" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Neraca: Aset, Liabilitas & Ekuitas (Rp Miliar)
                    </h3>
                    <div className="h-60 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={finChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey="year" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                          <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#0f172a",
                              borderColor: "#334155",
                              borderRadius: 8,
                              fontSize: 12,
                            }}
                          />
                          <Legend />
                          <Bar dataKey="aset" name="Aset (M)" fill="#64748b" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="liabilitas" name="Liabilitas (M)" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="ekuitas" name="Ekuitas (M)" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </>
              )}

              {divChartData.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Histori Dividen per Lembar (Rp)
                  </h3>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={divChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="year" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0f172a",
                            borderColor: "#334155",
                            borderRadius: 8,
                            fontSize: 12,
                          }}
                        />
                        <Bar dataKey="dividen" name="Dividen (Rp/lbr)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "notes" && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                  <label className="block text-xs font-semibold text-slate-300">
                    Underwriter IPO (Kode Broker)
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: YP, CC, RF"
                    value={uwDraft}
                    onChange={(e) => setUwDraft(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Diimpor otomatis dari Monitoring Saham Scalping.xlsx jika tersedia.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                  <label className="block text-xs font-semibold text-slate-300">
                    Free Float / Kepemilikan Masyarakat (%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Contoh: 35.85"
                    value={ffDraft}
                    onChange={(e) => setFfDraft(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Persentase saham beredar di publik (berguna untuk filter scalping).
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
                <label className="block text-xs font-semibold text-slate-300">
                  Catatan Riset & Trading Plan ({stock.ticker})
                </label>
                <textarea
                  rows={6}
                  placeholder="Tulis tesis investasi, area support/resistance, katalis laporan keuangan, atau jadwal cum-date dividen..."
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-100 outline-none focus:border-emerald-500"
                />
                <div className="mt-3 flex justify-end">
                  <button
                    onClick={handleSaveAllNotes}
                    disabled={saving}
                    className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? "Menyimpan..." : "Simpan Catatan & Metadata"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
