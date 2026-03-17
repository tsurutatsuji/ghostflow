import { NextResponse } from "next/server";
import { readFileSync } from "fs";
import { join } from "path";
import type { HistoryEntry } from "@/types/workflow";

const HISTORY_PATH = join(process.cwd(), "data", "history.json");

export async function GET() {
  const history: HistoryEntry[] = JSON.parse(
    readFileSync(HISTORY_PATH, "utf-8")
  );
  return NextResponse.json(history);
}
