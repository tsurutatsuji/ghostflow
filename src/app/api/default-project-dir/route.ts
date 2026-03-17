import { NextResponse } from "next/server";
import { existsSync, mkdirSync } from "fs";
import { join } from "path";
import { homedir } from "os";

export async function GET() {
  // デフォルトのプロジェクト保存先: ~/Projects
  const base = join(homedir(), "Projects");
  if (!existsSync(base)) {
    try {
      mkdirSync(base, { recursive: true });
    } catch {
      // 作成失敗してもパスは返す
    }
  }
  return NextResponse.json({ base });
}
