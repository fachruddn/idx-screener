# IDX Screener Pro — Fundamental & Scalping Radar (BEI / `*.JK`)

Dashboard screener saham Bursa Efek Indonesia (IDX) yang mengintegrasikan **seluruh aset spreadsheet dan kriteria investasi pribadi** dari folder `Database Saham` dengan **sinkronisasi harga & fundamental live dari Yahoo Finance (`*.JK`)**.

## Fitur Utama
1. **ETL Importer Otomatis dari `Database Saham`** (`npm run import:excel`):
   - **865 emiten IDX** (kode, nama, sektor, papan pencatatan, tanggal IPO, jumlah saham) dari `Daftar Saham.xlsx`.
   - **Histori Laporan Keuangan 2016–2023, Kas & Hutang, Harga, dan Dividen** dari `Analisa Saham.xlsx`.
   - **Watchlist Scalping + Underwriter IPO + Free Float Masyarakat (%)** dari `Monitoring Saham Scalping.xlsx` (menggantikan rumus `GOOGLEFINANCE` yang rusak di Excel).
   - **Daftar Indeks IDX** (`IDX30`, `LQ45`, `IDX80`, `KOMPAS100`, `PEFINDO25`, `BISNIS-27`) dan **Strategi Investasi** dari `Buffettology Sustainable Growth.txt`.
2. **Fundamental Screener + Preset Kriteria Pribadi**:
   - **Strict Deep Value**: `PBV < 1`, `PER < 10x`, `DER < 100%`, `ROE >= 10%`, `ROA >= 6%`.
   - **Berani Bertahan**: `PER < 8x`, `PBV < 1.5`, `DER < 100%`, rutin dividen.
   - **Graham Undervalued**: `PER × PBV < 22.5` & Margin of Safety `>= 20%` (`Harga Wajar = √(22.5 × BVPS × EPS)`).
   - **Dividend Hunter**, **Buffettology Growth**, **Greenblatt Magic Formula**, **Tiny Titans**, **Value & Price Momentum**.
   - Filter kustom lengkap + **Export CSV**.
3. **Scalping Radar & RVOL Anomaly Monitor**:
   - Memantau **RVOL (Volume / Avg Volume 20H)**, **Sparkline tren 60 hari**, **Value Transaksi (Rp)**, **Intraday Range %**, **Underwriter IPO**, dan **Free Float Masyarakat (%)**.
   - Filter cepat harga (`Rp 50–200`, `Rp 50–500`), `RVOL >= 1.5x / 2.0x`, `Masyarakat <= 25% / 40%`, serta tambah/hapus ticker scalping.
4. **Deep-Dive Analisa Emiten (Pengganti Sheet `Analisa Saham.xlsx`)**:
   - Checklist 12 rasio fundamental & solvabilitas (termasuk Cash Ratio, Quick Ratio, Current Ratio, DPR).
   - **Simulator Harga Wajar Interaktif** (slider Target PBV & Target PER + upside/downside).
   - Grafik harga 60 hari, Pendapatan vs Laba Bersih, Neraca (Aset/Liabilitas/Ekuitas), dan Histori Dividen.
   - Catatan riset pribadi & edit metadata Underwriter/Free Float tersimpan lokal di `data/user-state.json`.

## Menjalankan Secara Lokal
```bash
npm install
npm run import:excel   # Impor dari folder Database Saham
npm run sync:live      # Tarik harga & fundamental live batch awal
npm run dev            # Jalankan di http://localhost:3001
```

## Menjalankan Test & Validasi
```bash
npm run test:engine
npm run typecheck
npm run build
```

## Deploy ke GitHub + Vercel (Go Live Gratis)
Aplikasi ini sudah **Cloud/Serverless-ready** (`outputFileTracingIncludes` untuk bundle `data/`, konversi otomatis `USD → IDR`, dan penyimpanan `localStorage` untuk watchlist, catatan riset, serta cache live sync di browser).

1. Buat repository baru di GitHub (misalnya `idx-screener`).
2. Push repository lokal ini ke GitHub:
   ```bash
   git remote add origin https://github.com/<USERNAME>/idx-screener.git
   git push -u origin main
   ```
3. Buka [vercel.com/new](https://vercel.com/new), pilih **Import Git Repository** → pilih `idx-screener` → klik **Deploy**.
4. Setiap kali Anda menjalankan `npm run import:excel` di PC lokal lalu `git push`, Vercel otomatis membangun ulang dan memperbarui aplikasi live Anda.
