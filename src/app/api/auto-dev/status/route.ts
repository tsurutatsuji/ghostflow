import { NextRequest, NextResponse } from "next/server";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

const STATE_PATH = join(process.cwd(), "data", "auto-dev-state.json");

/**
 * GET /api/auto-dev/status?projectId=xxx
 * auto-dev-state.json から指定プロジェクトのライブステータスを返す。
 * UIが3秒ポーリングで叩く軽量API。
 */
export async function GET(req: NextRequest) {
  const projectId = req.nextUrl.searchParams.get("projectId");

  if (!existsSync(STATE_PATH)) {
    return NextResponse.json({ error: "state not found" }, { status: 404 });
  }

  try {
    const state = JSON.parse(readFileSync(STATE_PATH, "utf-8"));

    if (projectId) {
      const ps = state.activeProjects?.find(
        (p: { projectId: string }) => p.projectId === projectId
      );
      if (!ps) {
        return NextResponse.json({
          liveStatus: null,
          currentPhase: null,
          loopCount: 0,
        });
      }
      return NextResponse.json({
        liveStatus: ps.liveStatus || null,
        currentPhase: ps.currentPhase,
        loopCount: ps.loopCount,
        validationPostCount: ps.validationPosts?.length || 0,
        phaseLogs: ps.phaseLogs || [],
      });
    }

    // projectId 未指定: 全プロジェクトのステータスを返す
    const statuses = (state.activeProjects || []).map(
      (ps: { projectId: string; currentPhase: string; loopCount: number; liveStatus?: unknown }) => ({
        projectId: ps.projectId,
        currentPhase: ps.currentPhase,
        loopCount: ps.loopCount,
        liveStatus: ps.liveStatus || null,
      })
    );
    return NextResponse.json({ projects: statuses });
  } catch {
    return NextResponse.json({ error: "parse error" }, { status: 500 });
  }
}
