import fs from "fs";
import path from "path";
import { loadSkillStats } from "./skill-stats";
import { loadSkillById } from "./skill-loader";
import type { SkillStats } from "@/types/skill";

const SKILLS_DIR = path.join(process.cwd(), "data", "skills");

/** 改善提案の型 */
export interface SkillImprovement {
  skillId: string;
  skillName: string;
  stats: SkillStats;
  suggestions: string[];
  applied: boolean;
}

/** 成功率の閾値（これ以下のスキルが改善対象） */
const IMPROVEMENT_THRESHOLD = 0.3;

/** 最低使用回数（データ不足のスキルは対象外） */
const MIN_USES = 3;

/**
 * skill-stats.json を分析し、成功率が低いスキルを検出して改善提案を生成する。
 * LLMは使わず、ルールベースで改善提案を行う（トークン節約）。
 */
export function analyzeAndImproveSkills(): SkillImprovement[] {
  const stats = loadSkillStats();
  const improvements: SkillImprovement[] = [];

  for (const [skillId, skillStats] of Object.entries(stats)) {
    // データ不足のスキルはスキップ
    if (skillStats.totalUses < MIN_USES) continue;

    // 成功率が閾値以下のスキルを検出
    if (skillStats.successRate > IMPROVEMENT_THRESHOLD) continue;

    const skill = loadSkillById(skillId);
    if (!skill) continue;

    // ルールベースで改善提案を生成
    const suggestions = generateSuggestions(skill.content, skillStats);

    if (suggestions.length === 0) continue;

    // スキルMDファイルに改善履歴を追記
    const applied = appendImprovementHistory(skillId, suggestions, skillStats);

    improvements.push({
      skillId,
      skillName: skill.name,
      stats: skillStats,
      suggestions,
      applied,
    });
  }

  return improvements;
}

/**
 * スキルの内容と統計からルールベースで改善提案を生成する。
 * LLMを使わないので追加コストゼロ。
 */
function generateSuggestions(content: string, stats: SkillStats): string[] {
  const suggestions: string[] = [];
  const contentLower = content.toLowerCase();

  // ルール1: 手順がない → 具体的な手順を追加すべき
  if (!contentLower.includes("手順") && !contentLower.includes("ステップ") && !contentLower.includes("step")) {
    suggestions.push("具体的な手順（ステップバイステップ）を追加する。抽象的な指示だけでは実行時にエラーが起きやすい。");
  }

  // ルール2: エラーハンドリングの言及がない
  if (!contentLower.includes("エラー") && !contentLower.includes("error") && !contentLower.includes("失敗")) {
    suggestions.push("エラー発生時の対処手順を追加する。エラーハンドリングの指示がないと、失敗時にリカバリーできない。");
  }

  // ルール3: 出力フォーマットの指定がない
  if (!contentLower.includes("フォーマット") && !contentLower.includes("format") && !contentLower.includes("出力形式")) {
    suggestions.push("期待する出力フォーマットを明示する。出力形式が曖昧だと、後続ノードが結果をパースできない。");
  }

  // ルール4: 例がない → 具体例を追加すべき
  if (!contentLower.includes("例:") && !contentLower.includes("例：") && !contentLower.includes("example")) {
    suggestions.push("具体的な入力/出力の例を追加する。例があるとLLMの精度が向上する。");
  }

  // ルール5: 失敗率が極端に高い（成功率10%以下）
  if (stats.successRate <= 0.1 && stats.totalUses >= 5) {
    suggestions.push(`成功率が${Math.round(stats.successRate * 100)}%と極端に低い。スキルの前提条件や適用範囲を見直す必要がある。`);
  }

  // ルール6: 内容が短すぎる（200文字以下）
  if (content.length < 200) {
    suggestions.push("スキルの内容が短すぎる。より詳細な指示・制約・コンテキストを追加する。");
  }

  // ルール7: 制約条件がない
  if (!contentLower.includes("制約") && !contentLower.includes("注意") && !contentLower.includes("禁止") && !contentLower.includes("constraint")) {
    suggestions.push("制約条件・注意事項を追加する。やってはいけないことを明示すると、不適切な出力を防げる。");
  }

  return suggestions;
}

/**
 * スキルMDファイルの末尾に「改善履歴」セクションを追記する。
 * 元の内容は一切変更しない。
 */
function appendImprovementHistory(
  skillId: string,
  suggestions: string[],
  stats: SkillStats
): boolean {
  const filePath = path.join(SKILLS_DIR, `${skillId}.md`);
  if (!fs.existsSync(filePath)) return false;

  try {
    const content = fs.readFileSync(filePath, "utf-8");
    const now = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
    const successRatePercent = Math.round(stats.successRate * 100);

    const historyEntry = [
      "",
      "---",
      "",
      ...(content.includes("## 改善履歴") ? [] : ["## 改善履歴", ""]),
      `### ${now}（成功率: ${successRatePercent}%, 使用回数: ${stats.totalUses}）`,
      "",
      ...suggestions.map((s) => `- ${s}`),
      "",
    ].join("\n");

    fs.writeFileSync(filePath, content + historyEntry, "utf-8");
    return true;
  } catch {
    return false;
  }
}

/**
 * 特定のスキルの改善を実行する（単体テスト用）
 */
export function improveSkill(skillId: string): SkillImprovement | null {
  const stats = loadSkillStats();
  const skillStats = stats[skillId];
  if (!skillStats) return null;

  const skill = loadSkillById(skillId);
  if (!skill) return null;

  const suggestions = generateSuggestions(skill.content, skillStats);
  if (suggestions.length === 0) return null;

  const applied = appendImprovementHistory(skillId, suggestions, skillStats);

  return {
    skillId,
    skillName: skill.name,
    stats: skillStats,
    suggestions,
    applied,
  };
}
