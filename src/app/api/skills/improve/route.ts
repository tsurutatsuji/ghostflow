import { analyzeAndImproveSkills } from "@/lib/skill-improver";
import { loadSkillStats } from "@/lib/skill-stats";

/**
 * GET /api/skills/improve
 *
 * スキル統計を分析し、成功率が低いスキルの改善を実行する。
 * LLMは使わず、ルールベースで改善提案を生成してスキルMDに追記する。
 *
 * レスポンス:
 * - improvements: 改善を実行したスキルの一覧
 * - stats: 全スキルの現在の統計
 */
export async function GET() {
  try {
    const stats = loadSkillStats();
    const improvements = analyzeAndImproveSkills();

    return Response.json({
      improvements,
      stats,
      summary: {
        totalSkillsTracked: Object.keys(stats).length,
        skillsImproved: improvements.length,
        skillsWithLowSuccessRate: Object.entries(stats).filter(
          ([, s]) => s.totalUses >= 3 && s.successRate <= 0.3
        ).length,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return Response.json(
      { error: "スキル改善の実行に失敗しました", detail: message },
      { status: 500 }
    );
  }
}
