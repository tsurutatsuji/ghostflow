import { NextResponse } from "next/server";
import { readFileSync } from "fs";
import { join } from "path";
import type { HistoryEntry } from "@/types/workflow";

const HISTORY_PATH = join(process.cwd(), "data", "history.json");

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const history: HistoryEntry[] = JSON.parse(
    readFileSync(HISTORY_PATH, "utf-8")
  );
  const filtered = history.filter((h) => h.workflowId === id);
  return NextResponse.json(filtered);
}
