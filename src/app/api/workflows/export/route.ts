import { NextResponse } from "next/server";
import { readFileSync } from "fs";
import { join } from "path";
import type { Workflow } from "@/types/workflow";

const DATA_PATH = join(process.cwd(), "data", "workflows.json");

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  const workflows: Workflow[] = JSON.parse(readFileSync(DATA_PATH, "utf-8"));

  if (id) {
    const wf = workflows.find((w) => w.id === id);
    if (!wf) {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    // 実行状態をクリーンアップしてエクスポート
    const clean = { ...wf };
    delete clean.lastRunAt;
    delete clean.lastStatus;
    clean.nodes = clean.nodes.map((n) => ({
      id: n.id,
      label: n.label,
      prompt: n.prompt,
      x: n.x,
      y: n.y,
    }));
    return NextResponse.json(clean);
  }

  return NextResponse.json(workflows);
}
