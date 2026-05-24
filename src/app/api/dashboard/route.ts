import { readFile } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

export async function GET() {
  try {
    const file = path.join(process.cwd(), "public", "data", "dashboard_data.json");
    const payload = await readFile(file, "utf-8");
    return new NextResponse(payload, {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Dashboard data is unavailable. Run the data pipeline to regenerate public/data/dashboard_data.json.",
        detail: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}
