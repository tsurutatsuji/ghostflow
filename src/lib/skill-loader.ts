import fs from "fs";
import path from "path";
import matter from "gray-matter";
// @ts-expect-error — wink-bm25-text-search has no type declarations
import bm25 from "wink-bm25-text-search";
// @ts-expect-error — wink-nlp-utils has no type declarations
import nlp from "wink-nlp-utils";
import type { Skill } from "@/types/skill";
import { getSkillSuccessRate } from "./skill-stats";

const SKILLS_DIR = path.join(process.cwd(), "data", "skills");

/** data/skills/ ディレクトリの全スキルを読み込む */
export function loadAllSkills(): Skill[] {
  if (!fs.existsSync(SKILLS_DIR)) return [];
  const files = fs.readdirSync(SKILLS_DIR).filter((f) => f.endsWith(".md"));
  const skills: Skill[] = [];
  for (const file of files) {
    const skill = loadSkillFromFile(path.join(SKILLS_DIR, file));
    if (skill) skills.push(skill);
  }
  return skills;
}

/** IDで単一スキルを読み込む */
export function loadSkillById(id: string): Skill | null {
  const filePath = path.join(SKILLS_DIR, `${id}.md`);
  if (!fs.existsSync(filePath)) return null;
  return loadSkillFromFile(filePath);
}

/** スキルファイルをパースする */
function loadSkillFromFile(filePath: string): Skill | null {
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    const { data, content } = matter(raw);
    const id = path.basename(filePath, ".md");
    return {
      id,
      name: data.name || id,
      description: data.description || "",
      category: data.category,
      type: data.type,
      phases: Array.isArray(data.phases) ? data.phases : undefined,
      content: content.trim(),
    };
  } catch {
    return null;
  }
}

/** 指定スキルを結合してsystemPromptを構築する */
export function buildSystemPrompt(skillIds: string[]): string {
  const parts: string[] = [];
  for (const id of skillIds) {
    const skill = loadSkillById(id);
    if (skill) {
      parts.push(`## スキル: ${skill.name}\n\n${skill.content}`);
    }
  }
  if (parts.length === 0) return "";
  return parts.join("\n\n---\n\n");
}

/**
 * BM25を使ってプロンプト内容から最適なスキルを自動選択する。
 * BM25は検索エンジンと同じアルゴリズムで、単語の希少性を考慮してスコアリングする。
 * LLMを使わないので追加コストゼロ。
 */
export function autoSelectSkills(
  prompt: string,
  allSkills: Skill[],
  phaseId?: string
): string[] {
  // phase-config タイプのスキルは自動選択から除外
  const selectableSkills = allSkills.filter((s) => s.type !== "phase-config");
  if (selectableSkills.length === 0) return [];

  try {
    const engine = bm25();

    // BM25エンジンの設定: 日本語テキストをトークン化するパイプライン
    engine.defineConfig({ fldWeights: { name: 3, description: 2, body: 1 } });
    engine.definePrepTasks([
      nlp.string.lowerCase,
      nlp.string.tokenize0,
      nlp.tokens.removeWords,
      nlp.tokens.stem,
    ]);

    // 全スキルをインデックスに追加
    for (const skill of selectableSkills) {
      engine.addDoc(
        {
          name: skill.name,
          description: skill.description,
          body: `${skill.category || ""} ${skill.content.substring(0, 500)}`,
        },
        skill.id
      );
    }
    engine.consolidate();

    // プロンプトで検索
    const results: [string, number][] = engine.search(prompt);

    // スコアが付いたスキルIDにスキル成功率+フェーズマッチを反映してリランキング
    // finalScore = bm25Score * (0.5 + 0.5 * successRate) * phaseBonus
    const reranked = results
      .slice(0, 6) // 上位6つから再ランキング
      .map(([id, bm25Score]: [string, number]) => {
        const successRate = getSkillSuccessRate(id);
        // フェーズマッチボーナス: スキルの phases に phaseId が含まれていれば 1.5倍
        const skill = selectableSkills.find((s) => s.id === id);
        const phaseBonus = phaseId && skill?.phases?.includes(phaseId) ? 1.5 : 1.0;
        const finalScore = bm25Score * (0.5 + 0.5 * successRate) * phaseBonus;
        return { id, finalScore };
      })
      .sort((a, b) => b.finalScore - a.finalScore);

    return reranked.slice(0, 3).map((r) => r.id);
  } catch {
    // BM25でエラーが出た場合はフォールバック（単純マッチ）
    return fallbackKeywordMatch(prompt, selectableSkills);
  }
}

/** フォールバック: 単純なキーワードマッチ */
function fallbackKeywordMatch(prompt: string, allSkills: Skill[]): string[] {
  const promptLower = prompt.toLowerCase();
  const scored: { id: string; score: number }[] = [];

  for (const skill of allSkills) {
    let score = 0;
    const keywords = `${skill.name} ${skill.description} ${skill.category || ""}`
      .split(/[\s、。・,.\-_/]+/)
      .filter((w) => w.length >= 2);
    for (const kw of keywords) {
      if (promptLower.includes(kw.toLowerCase())) {
        score += 1;
      }
    }
    if (score > 0) scored.push({ id: skill.id, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.filter((s) => s.score >= 1).map((s) => s.id);
}

/**
 * 新しいスキルと既存スキルの重複をチェックする。
 */
export function checkDuplicates(
  newSkill: { name: string; description: string; content: string },
  allSkills: Skill[]
): { skillId: string; skillName: string; similarity: string }[] {
  const newKeywords = new Set(
    `${newSkill.name} ${newSkill.description} ${newSkill.content}`
      .split(/[\s、。・,.\-_/]+/)
      .filter((w) => w.length >= 2)
      .map((k) => k.toLowerCase())
  );
  if (newKeywords.size === 0) return [];

  const results: { skillId: string; skillName: string; similarity: string }[] = [];
  for (const skill of allSkills) {
    const existingKeywords = `${skill.name} ${skill.description} ${skill.content}`
      .split(/[\s、。・,.\-_/]+/)
      .filter((w) => w.length >= 2)
      .map((k) => k.toLowerCase());
    const overlap = existingKeywords.filter((k) => newKeywords.has(k)).length;
    const ratio = overlap / Math.max(newKeywords.size, 1);
    if (ratio >= 0.3) {
      results.push({
        skillId: skill.id,
        skillName: skill.name,
        similarity: `${Math.round(ratio * 100)}%`,
      });
    }
  }
  return results;
}

/** スキルをMarkdownファイルとして保存する */
export function saveSkill(skill: {
  id: string;
  name: string;
  description: string;
  category?: string;
  content: string;
}): void {
  if (!fs.existsSync(SKILLS_DIR)) {
    fs.mkdirSync(SKILLS_DIR, { recursive: true });
  }
  const frontmatter = [
    "---",
    `name: ${skill.name}`,
    `description: ${skill.description}`,
    ...(skill.category ? [`category: ${skill.category}`] : []),
    "---",
  ].join("\n");
  const filePath = path.join(SKILLS_DIR, `${skill.id}.md`);
  fs.writeFileSync(filePath, `${frontmatter}\n\n${skill.content}`, "utf-8");
}

/** スキルファイルを削除する */
export function deleteSkill(id: string): boolean {
  const filePath = path.join(SKILLS_DIR, `${id}.md`);
  if (!fs.existsSync(filePath)) return false;
  fs.unlinkSync(filePath);
  return true;
}

/** phase-config タイプのスキル（フェーズ構成）を全て読み込む */
export function loadPhaseConfigs(): Skill[] {
  const all = loadAllSkills();
  return all.filter((s) => s.type === "phase-config");
}

/** 文字列をスラッグ化する（日本語対応） */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\u3000-\u9fff\uff00-\uffef]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 50) || `skill-${Date.now()}`;
}
