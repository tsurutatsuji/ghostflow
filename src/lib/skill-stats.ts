import fs from "fs";
import path from "path";
import type { SkillStats, SkillStatsMap } from "@/types/skill";

const STATS_PATH = path.join(process.cwd(), "data", "skill-stats.json");

/** スキル統計を読み込む */
export function loadSkillStats(): SkillStatsMap {
  try {
    if (!fs.existsSync(STATS_PATH)) return {};
    return JSON.parse(fs.readFileSync(STATS_PATH, "utf-8"));
  } catch {
    return {};
  }
}

/** スキル統計を保存する */
function saveSkillStats(stats: SkillStatsMap): void {
  const dir = path.dirname(STATS_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(STATS_PATH, JSON.stringify(stats, null, 2), "utf-8");
}

/**
 * WF実行結果をスキル統計に記録する。
 * skillIds: 使用されたスキルID一覧
 * success: WFが成功したかどうか
 */
export function recordSkillResult(
  skillIds: string[],
  success: boolean
): void {
  const stats = loadSkillStats();
  const now = new Date().toISOString();

  for (const id of skillIds) {
    if (!stats[id]) {
      stats[id] = {
        totalUses: 0,
        successes: 0,
        failures: 0,
        successRate: 0,
        lastUsedAt: now,
      };
    }
    stats[id].totalUses += 1;
    if (success) {
      stats[id].successes += 1;
    } else {
      stats[id].failures += 1;
    }
    stats[id].successRate =
      stats[id].totalUses > 0
        ? stats[id].successes / stats[id].totalUses
        : 0;
    stats[id].lastUsedAt = now;
  }

  saveSkillStats(stats);
}

/** スキルの成功率を取得する（未記録なら0.5を返す） */
export function getSkillSuccessRate(skillId: string): number {
  const stats = loadSkillStats();
  const s = stats[skillId];
  if (!s || s.totalUses === 0) return 0.5; // デフォルト: 中立
  return s.successRate;
}
