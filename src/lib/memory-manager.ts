import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join } from "path";

/** メモリエントリの型 */
export interface MemoryEntry {
  id: string;
  type: "success" | "failure" | "context";
  content: string;
  source?: string;
  createdAt: string;
}

const DATA_DIR = join(process.cwd(), "data", "projects");

function getMemoryPath(projectId: string): string {
  const dir = join(DATA_DIR, projectId);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  return join(dir, "memory.json");
}

/** プロジェクトのメモリを読み込む */
export function loadMemory(projectId: string): MemoryEntry[] {
  const path = getMemoryPath(projectId);
  if (!existsSync(path)) return [];
  try {
    return JSON.parse(readFileSync(path, "utf-8"));
  } catch {
    return [];
  }
}

/** メモリにエントリを追加（最大50件、古いものから削除） */
export function addMemory(projectId: string, entry: Omit<MemoryEntry, "id" | "createdAt">): void {
  const memories = loadMemory(projectId);
  memories.push({
    ...entry,
    id: `mem-${Date.now()}`,
    createdAt: new Date().toISOString(),
  });
  // 最大50件
  if (memories.length > 50) {
    memories.splice(0, memories.length - 50);
  }
  writeFileSync(getMemoryPath(projectId), JSON.stringify(memories, null, 2), "utf-8");
}

/** CLAUDE.md用にメモリを整形（直近10件） */
export function getMemoryForClaudeMd(projectId: string): string {
  const memories = loadMemory(projectId);
  if (memories.length === 0) return "";

  const recent = memories.slice(-10);
  const failures = recent.filter((m) => m.type === "failure");
  const successes = recent.filter((m) => m.type === "success");

  let md = "";

  if (failures.length > 0) {
    md += `### 失敗パターン\n`;
    for (const m of failures) {
      md += `- ${m.content}\n`;
    }
    md += `\n`;
  }

  if (successes.length > 0) {
    md += `### 成功パターン\n`;
    for (const m of successes) {
      md += `- ${m.content}\n`;
    }
    md += `\n`;
  }

  return md;
}
