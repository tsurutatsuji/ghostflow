import { NextResponse } from "next/server";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";
import type { Project, Phase } from "@/types/project";

const DATA_PATH = join(process.cwd(), "data", "projects.json");

function readProjects(): Project[] {
  return JSON.parse(readFileSync(DATA_PATH, "utf-8"));
}

function writeProjects(projects: Project[]) {
  writeFileSync(DATA_PATH, JSON.stringify(projects, null, 2), "utf-8");
}

export async function GET() {
  return NextResponse.json(readProjects());
}

export async function POST(req: Request) {
  const body = await req.json();
  const projects = readProjects();

  // ディレクトリが存在しなければ作成
  const projectDir = body.projectDir as string;
  if (projectDir && !existsSync(projectDir)) {
    try {
      mkdirSync(projectDir, { recursive: true });
    } catch {
      return NextResponse.json(
        { error: "ディレクトリの作成に失敗しました" },
        { status: 400 }
      );
    }
  }

  const newProject: Project = {
    id: `proj-${Date.now()}`,
    name: body.name || "新規プロジェクト",
    description: body.description || "",
    templateId: body.templateId,
    projectDir: body.projectDir || "",
    phases: body.phases || [],
    currentPhase: body.currentPhase || "research",
    techStack: body.techStack,
    targetUser: body.targetUser,
    painPoints: body.painPoints,
    differentiation: body.differentiation,
    doNotList: body.doNotList,
    designPrinciples: body.designPrinciples,
    createdAt: new Date().toISOString(),
  };

  projects.push(newProject);
  writeProjects(projects);

  // CLAUDE.md 自動生成（projectDir がある場合）
  if (newProject.projectDir && existsSync(newProject.projectDir)) {
    try {
      const { generateClaudeMd } = await import("@/lib/claude-md-generator");
      const claudeMd = generateClaudeMd(newProject);
      writeFileSync(join(newProject.projectDir, "CLAUDE.md"), claudeMd, "utf-8");
    } catch {
      // 生成失敗は無視
    }
  }

  return NextResponse.json(newProject, { status: 201 });
}

export async function PUT(req: Request) {
  const body = await req.json();
  const projects = readProjects();
  const index = projects.findIndex((p) => p.id === body.id);

  if (index === -1) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const project = { ...projects[index], ...body, updatedAt: new Date().toISOString() };

  // demand-validation fail → pain-research にループバック
  const currentPhase = project.phases.find((p: Phase) => p.id === project.currentPhase);
  if (
    currentPhase &&
    currentPhase.id === "demand-validation" &&
    currentPhase.validationResult === "fail" &&
    currentPhase.loopBackTo
  ) {
    // 現在フェーズをループバック先に変更
    project.currentPhase = currentPhase.loopBackTo;
    // ループバック先のフェーズを active に戻す
    for (const phase of project.phases) {
      if (phase.id === currentPhase.loopBackTo) {
        phase.status = "active";
      }
    }
    // demand-validation のステータスをリセット
    currentPhase.status = "locked";
    currentPhase.validationResult = "pending";
  }

  projects[index] = project;
  writeProjects(projects);

  // CLAUDE.md 自動生成（projectDir がある場合）
  if (project.projectDir) {
    try {
      const { generateClaudeMd } = await import("@/lib/claude-md-generator");
      const claudeMd = generateClaudeMd(project);
      const claudeMdPath = join(project.projectDir, "CLAUDE.md");
      if (existsSync(project.projectDir)) {
        writeFileSync(claudeMdPath, claudeMd, "utf-8");
      }
    } catch {
      // CLAUDE.md 生成失敗は無視（メイン処理を止めない）
    }
  }

  return NextResponse.json(projects[index]);
}

export async function DELETE(req: Request) {
  const { id } = await req.json();
  let projects = readProjects();
  projects = projects.filter((p) => p.id !== id);
  writeProjects(projects);
  return NextResponse.json({ ok: true });
}
