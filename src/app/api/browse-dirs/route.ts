import { NextResponse } from "next/server";
import { readdirSync, statSync, existsSync } from "fs";
import { join } from "path";
import { homedir } from "os";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawPath = searchParams.get("path");

  // パスが未指定ならホームディレクトリ
  const targetPath = rawPath || homedir();

  if (!existsSync(targetPath)) {
    return NextResponse.json({ error: "パスが存在しません", dirs: [], current: targetPath });
  }

  try {
    const entries = readdirSync(targetPath, { withFileTypes: true });
    const dirs = entries
      .filter((e) => {
        // ディレクトリのみ、隠しフォルダ除外
        if (!e.isDirectory()) return false;
        if (e.name.startsWith(".")) return false;
        if (e.name === "node_modules") return false;
        if (e.name === "$Recycle.Bin" || e.name === "System Volume Information") return false;
        // アクセスできるか確認
        try {
          statSync(join(targetPath, e.name));
          return true;
        } catch {
          return false;
        }
      })
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));

    // 親ディレクトリ
    const parent = join(targetPath, "..");
    const hasParent = parent !== targetPath;

    return NextResponse.json({
      current: targetPath,
      parent: hasParent ? parent : null,
      dirs,
    });
  } catch {
    return NextResponse.json({ error: "ディレクトリの読み取りに失敗しました", dirs: [], current: targetPath });
  }
}
