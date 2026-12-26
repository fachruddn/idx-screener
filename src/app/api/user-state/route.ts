import { NextResponse } from "next/server";
import { readDatabase, readUserState, writeDatabase, writeUserState } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(readUserState());
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action:
        | "toggle-watchlist"
        | "toggle-scalping"
        | "save-note"
        | "update-scalping-meta";
      ticker: string;
      note?: string;
      underwriter?: string;
      freeFloatPct?: number | null;
    };

    const ticker = String(body.ticker || "").trim().toUpperCase();
    if (!ticker) {
      return NextResponse.json({ error: "Ticker wajib diisi" }, { status: 400 });
    }

    const state = readUserState();

    if (body.action === "toggle-watchlist") {
      const set = new Set(state.customWatchlist || []);
      if (set.has(ticker)) set.delete(ticker);
      else set.add(ticker);
      state.customWatchlist = [...set];
      writeUserState(state);
    } else if (body.action === "toggle-scalping") {
      const db = readDatabase();
      const stock = db.stocks.find((s) => s.ticker === ticker);
      const set = new Set(state.scalpingWatchlist || []);
      if (set.has(ticker) || stock?.inScalpingWatchlist) {
        set.delete(ticker);
        if (stock) stock.inScalpingWatchlist = false;
      } else {
        set.add(ticker);
        if (stock) stock.inScalpingWatchlist = true;
      }
      state.scalpingWatchlist = [...set];
      writeUserState(state);
      writeDatabase(db);
    } else if (body.action === "save-note") {
      state.notes = state.notes || {};
      const cleaned = (body.note || "").trim();
      if (cleaned) state.notes[ticker] = cleaned;
      else delete state.notes[ticker];
      writeUserState(state);
    } else if (body.action === "update-scalping-meta") {
      const db = readDatabase();
      const stock = db.stocks.find((s) => s.ticker === ticker);
      if (stock) {
        if (body.underwriter !== undefined) {
          stock.underwriter = body.underwriter.trim() || null;
        }
        if (body.freeFloatPct !== undefined) {
          stock.freeFloatPct = body.freeFloatPct;
        }
        writeDatabase(db);
      }
    }

    return NextResponse.json({ ok: true, userState: state });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save state" },
      { status: 500 }
    );
  }
}
