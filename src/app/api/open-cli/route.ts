import { exec } from "child_process";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { NextResponse } from "next/server";
import { generateClaudeMd } from "@/lib/claude-md-generator";
import type { Project } from "@/types/project";

const PROJECTS_PATH = join(process.cwd(), "data", "projects.json");

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const projectDir = (body.projectDir as string) || process.cwd();
  const projectId = body.projectId as string | undefined;
  const gitBash = process.env.CLAUDE_CODE_GIT_BASH_PATH || "D:\\Git\\bin\\bash.exe";

  // プロジェクトIDがある場合、CLAUDE.mdを自動生成
  if (projectId) {
    try {
      const projects: Project[] = JSON.parse(readFileSync(PROJECTS_PATH, "utf-8"));
      const project = projects.find((p) => p.id === projectId);
      if (project) {
        const claudeMd = generateClaudeMd(project);
        writeFileSync(join(projectDir, "CLAUDE.md"), claudeMd, "utf-8");
      }
    } catch {
      // CLAUDE.md生成に失敗してもCLI起動は続行
    }
  }

  exec(
    `start "" cmd.exe /k "set CLAUDECODE= & set CLAUDE_CODE= & set CLAUDE_CODE_GIT_BASH_PATH=${gitBash} & cd /d ${projectDir} & claude"`,
    { cwd: projectDir, windowsHide: true }
  );
  return NextResponse.json({ ok: true });
}
