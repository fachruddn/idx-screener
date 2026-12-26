import { NextResponse } from "next/server";
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { isCloudDeployment } from "@/lib/db";

const execFileAsync = promisify(execFile);

export const dynamic = "force-dynamic";

export async function POST() {
  if (isCloudDeployment()) {
    return NextResponse.json(
      {
        error:
          "Re-import Excel lokal hanya tersedia saat dijalankan di PC lokal. Di mode Cloud (Vercel), gunakan tombol Sync Live Yahoo Finance atau jalankan `npm run import:excel` di PC lalu push ke GitHub.",
      },
      { status: 400 }
    );
  }

  try {
    const scriptPath = path.resolve(process.cwd(), "scripts", "import-database-saham.mjs");
    const { stdout, stderr } = await execFileAsync(process.execPath, [scriptPath], {
      cwd: process.cwd(),
      timeout: 60000,
    });
    return NextResponse.json({ ok: true, stdout, stderr });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Import failed" },
      { status: 500 }
    );
  }
}
