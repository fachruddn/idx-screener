"use client";

import React, { useState } from "react";
import { Database, FolderSync, RefreshCw, Sparkles } from "lucide-react";

interface SyncManagerViewProps {
  meta: {
    generatedAt: string;
    sourceFolder: string;
    isCloud?: boolean;
    totalTickers: number;
    liveSyncedCount: number;
    withFinancialHistoryCount: number;
    scalpingWatchlistCount: number;
  };
  onRunSync: (
    mode: "idx30" | "lq45" | "scalping" | "strategies" | "watchlist" | "tickers",
    tickers?: string[]
  ) => Promise<void>;
  onReimportExcel: () => Promise<void>;
  syncing: boolean;
  lastLog: string | null;
}

export function SyncManagerView({
  meta,
  onRunSync,
  onReimportExcel,
  syncing,
  lastLog,
}: SyncManagerViewProps) {
  const [customInput, setCustomInput] = useState("BBCA, BMRI, BBRI, BBNI, DSNG, PTBA, ADRO, ASII");

  const handleCustomSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const tickers = customInput
      .split(/[\s,;]+/)
      .map((t) => t.trim().toUpperCase())
      .filter((t) => /^[A-Z]{4}$/.test(t));
    if (tickers.length === 0) return;
    await onRunSync("tickers", tickers);
  };

  return (
    <div className="space-y-5">
      {/* Status Banner */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs text-slate-400">Total Emiten IDX Terdaftar</div>
          <div className="mt-1 font-mono text-2xl font-bold text-white">
            {meta.totalTickers}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Dari Daftar Saham.xlsx + Analisa Saham.xlsx
          </div>
        </div>

        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
          <div className="text-xs text-emerald-300">Tersinkronisasi Live (Yahoo Finance)</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-300">
            {meta.liveSyncedCount}
          </div>
          <div className="mt-1 text-[11px] text-emerald-200/60">
            Update terakhir:{" "}
            {meta.generatedAt
              ? new Date(meta.generatedAt).toLocaleString("id-ID")
              : "—"}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <div className="text-xs text-slate-400">Histori Lapkeu 2016–2023</div>
          <div className="mt-1 font-mono text-2xl font-bold text-cyan-300">
            {meta.withFinancialHistoryCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Radar Scalping: {meta.scalpingWatchlistCount} emiten
          </div>
        </div>
      </div>

      {/* Batch Live Sync Cards */}
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          <Sparkles className="h-4 w-4 text-emerald-400" />
          Sinkronisasi Harga, Sparkline & Fundamental Live (*.JK)
        </h3>
        <p className="mt-1 text-xs text-slate-400">
          Menarik harga terakhir, perubahan %, volume, RVOL 20 hari, PBV, PER, EPS, BVPS,
          ROE, ROA, NPM, DER, Current Ratio, dan Dividend Yield langsung dari Yahoo Finance.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { mode: "idx30", title: "Sync IDX30", desc: "30 saham paling likuid BEI" },
            { mode: "lq45", title: "Sync LQ45", desc: "45 saham unggulan LQ45" },
            { mode: "scalping", title: "Sync Scalping", desc: "Semua watchlist radar scalping" },
            { mode: "strategies", title: "Sync Strategi", desc: "Buffettology, Greenblatt, Dividen" },
            { mode: "watchlist", title: "Sync Watchlist", desc: "Saham bintang pilihan Anda" },
          ].map((btn) => (
            <button
              key={btn.mode}
              disabled={syncing}
              onClick={() =>
                onRunSync(
                  btn.mode as "idx30" | "lq45" | "scalping" | "strategies" | "watchlist"
                )
              }
              className="flex flex-col items-start rounded-xl border border-slate-700/80 bg-slate-900/70 p-3.5 text-left transition hover:border-emerald-500/50 hover:bg-slate-800 disabled:opacity-50"
            >
              <div className="flex w-full items-center justify-between">
                <span className="text-xs font-bold text-white">{btn.title}</span>
                <RefreshCw
                  className={`h-3.5 w-3.5 text-emerald-400 ${syncing ? "animate-spin" : ""}`}
                />
              </div>
              <span className="mt-1 text-[11px] text-slate-400">{btn.desc}</span>
            </button>
          ))}
        </div>

        {/* Custom Tickers Input */}
        <form onSubmit={handleCustomSync} className="mt-4 border-t border-slate-800 pt-4">
          <label className="block text-xs font-semibold text-slate-300">
            Sync Ticker Kustom (pisahkan dengan koma atau spasi)
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              className="min-w-[260px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={syncing}
              className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              Sync Ticker Ini
            </button>
          </div>
        </form>
      </div>

      {/* Local Excel ETL Re-import */}
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Database className="h-4 w-4 text-cyan-400" />
              ETL Pipeline: Re-import Folder Database Saham (Excel)
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Sumber:{" "}
              <code className="rounded bg-slate-900 px-1.5 py-0.5 text-cyan-300">
                {meta.sourceFolder || "Database Saham (Local Excel ETL)"}
              </code>
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {meta.isCloud
                ? "Mode Cloud (Vercel): data Excel sudah tertanam dalam bundle. Untuk memperbarui dari Excel baru, jalankan `npm run import:excel` di PC lokal lalu push ke GitHub."
                : "Membaca ulang Daftar Saham.xlsx, Analisa Saham.xlsx, Monitoring Saham Scalping.xlsx, evaluasi indeks IDX, dan Buffettology Sustainable Growth.txt tanpa menghapus cache live Yahoo Finance."}
            </p>
          </div>

          <button
            onClick={onReimportExcel}
            disabled={syncing || meta.isCloud}
            title={
              meta.isCloud
                ? "Hanya tersedia di mode PC lokal"
                : "Impor ulang folder Database Saham"
            }
            className="flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-4 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <FolderSync className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            {meta.isCloud ? "Khusus Mode Lokal" : "Jalankan Re-import Excel"}
          </button>
        </div>

        {lastLog && (
          <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] text-emerald-300">
            {lastLog}
          </pre>
        )}
      </div>
    </div>
  );
}
