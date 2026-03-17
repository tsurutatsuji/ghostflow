export interface Skill {
  id: string;           // ファイル名（拡張子なし）
  name: string;         // frontmatter.name
  description: string;  // frontmatter.description
  category?: string;    // frontmatter.category
  type?: string;        // frontmatter.type（例: "phase-config"）
  phases?: string[];    // frontmatter.phases — このスキルが有効なフェーズ
  content: string;      // Markdown本文
}

/** スキルの使用統計 */
export interface SkillStats {
  totalUses: number;
  successes: number;
  failures: number;
  successRate: number;
  lastUsedAt: string;
}

/** skill-stats.json の全体構造 */
export type SkillStatsMap = Record<string, SkillStats>;
