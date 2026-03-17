import { NextResponse } from "next/server";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import type { Project, Phase, PhaseId } from "@/types/project";
import { generateClaudeMd } from "@/lib/claude-md-generator";

const DATA_PATH = join(process.cwd(), "data", "projects.json");

/** プロジェクトのphases配列からフェーズ順序を動的に取得 */
function getPhaseOrder(project: Project): PhaseId[] {
  return project.phases.map((p) => p.id);
}

function readProjects(): Project[] {
  return JSON.parse(readFileSync(DATA_PATH, "utf-8"));
}

function writeProjects(projects: Project[]) {
  writeFileSync(DATA_PATH, JSON.stringify(projects, null, 2), "utf-8");
}

/**
 * GET /api/projects/[id]/phase — 現在のフェーズとチェックリストの状態を取得
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const projects = readProjects();
  const project = projects.find((p) => p.id === id);
  if (!project) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const currentPhase = project.phases.find((p) => p.id === project.currentPhase);
  return NextResponse.json({
    projectId: id,
    currentPhase: project.currentPhase,
    phase: currentPhase,
    phases: project.phases.map((p) => ({
      id: p.id,
      status: p.status,
      name: p.name,
    })),
  });
}

/**
 * PUT /api/projects/[id]/phase — チェックリスト更新 + フェーズ自動進行
 *
 * Body:
 *   { "checkIndex": 0 }                      — 特定のチェックリスト項目を完了にする
 *   { "checkIndex": [0, 1, 2] }              — 複数項目を一括完了
 *   { "allDone": true }                       — 全チェック完了 → 次フェーズへ自動進行
 *   { "notes": "メモ内容" }                   — メモを更新
 *   { "advance": true }                       — 強制的に次フェーズへ進行
 *   { "validationResult": "pass" | "fail" }   — 需要検証の結果を設定
 */
export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();
  const projects = readProjects();
  const projectIndex = projects.findIndex((p) => p.id === id);

  if (projectIndex === -1) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const project = { ...projects[projectIndex] };
  const phaseIndex = project.phases.findIndex((p: Phase) => p.id === project.currentPhase);
  if (phaseIndex === -1) {
    return NextResponse.json({ error: "phase not found" }, { status: 400 });
  }

  // phases を deep copy
  project.phases = project.phases.map((p: Phase) => ({
    ...p,
    checklist: p.checklist.map((c) => ({ ...c })),
  }));

  const phase = project.phases[phaseIndex];

  // チェックポイント保存（セーブ/レジューム）
  if (body.checkpoint !== undefined) {
    phase.checkpoint = {
      savedAt: new Date().toISOString(),
      summary: body.checkpoint.summary || "",
      artifacts: body.checkpoint.artifacts,
    };
  }

  // チェックリスト項目の完了
  if (body.checkIndex !== undefined) {
    const indices = Array.isArray(body.checkIndex) ? body.checkIndex : [body.checkIndex];
    for (const idx of indices) {
      if (typeof idx === "number" && idx >= 0 && idx < phase.checklist.length) {
        phase.checklist[idx].done = true;
      }
    }
  }

  // 全チェック完了
  if (body.allDone) {
    for (const item of phase.checklist) {
      item.done = true;
    }
  }

  // メモ更新
  if (body.notes !== undefined) {
    phase.notes = body.notes;
  }

  // 需要検証の結果
  if (body.validationResult) {
    phase.validationResult = body.validationResult;
  }

  // フェーズ自動進行の判定
  const allChecked = phase.checklist.every((c) => c.done);
  const shouldAdvance = body.advance || (allChecked && phase.checklist.length > 0);

  let advanced = false;

  if (shouldAdvance) {
    // demand-validation fail → ループバック
    if (
      phase.id === "demand-validation" &&
      phase.validationResult === "fail" &&
      phase.loopBackTo
    ) {
      phase.status = "locked";
      phase.validationResult = "pending";
      project.currentPhase = phase.loopBackTo;
      const loopTarget = project.phases.find((p: Phase) => p.id === phase.loopBackTo);
      if (loopTarget) loopTarget.status = "active";
      advanced = true;
    } else {
      // 次のフェーズへ進行
      const phaseOrder = getPhaseOrder(project);
      const currentIdx = phaseOrder.indexOf(project.currentPhase);
      if (currentIdx < phaseOrder.length - 1) {
        const nextPhaseId = phaseOrder[currentIdx + 1];
        phase.status = "completed";
        phase.completedAt = new Date().toISOString();
        const nextPhase = project.phases.find((p: Phase) => p.id === nextPhaseId);
        if (nextPhase) nextPhase.status = "active";
        project.currentPhase = nextPhaseId;
        advanced = true;
      }
    }
  }

  project.updatedAt = new Date().toISOString();
  projects[projectIndex] = project;
  writeProjects(projects);

  // CLAUDE.md 自動再生成
  if (project.projectDir && existsSync(project.projectDir)) {
    try {
      const claudeMd = generateClaudeMd(project);
      writeFileSync(join(project.projectDir, "CLAUDE.md"), claudeMd, "utf-8");
    } catch {
      // 失敗は無視
    }
  }

  const updatedPhase = project.phases.find((p: Phase) => p.id === project.currentPhase);
  return NextResponse.json({
    ok: true,
    advanced,
    currentPhase: project.currentPhase,
    phase: updatedPhase,
  });
}
