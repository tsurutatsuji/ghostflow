import type { Skill } from "@/types/skill";

/**
 * 外部スキルソースの型定義
 * 将来的に GitHub, npm, Web検索等から新スキルを自動取得する
 */
export interface SkillSource {
  /** ソースの識別子（例: "github-awesome", "npm-registry"） */
  id: string;
  /** ソースの表示名 */
  name: string;
  /** ソースの種類 */
  type: "github" | "npm" | "web" | "community";
  /** ソースのURL */
  url: string;
}

/** 取得したスキル候補 */
export interface SkillCandidate {
  /** 候補のスキル情報 */
  skill: Pick<Skill, "name" | "description" | "category" | "content">;
  /** 取得元ソース */
  source: SkillSource;
  /** 関連度スコア（0〜1） */
  relevanceScore: number;
  /** 取得日時 */
  fetchedAt: string;
}

/** 取得結果 */
export interface AcquireResult {
  /** 取得した候補 */
  candidates: SkillCandidate[];
  /** エラーがあれば */
  errors: { source: string; message: string }[];
}

/** 登録済みスキルソース一覧 */
const SKILL_SOURCES: SkillSource[] = [
  {
    id: "github-awesome-prompts",
    name: "Awesome ChatGPT Prompts",
    type: "github",
    url: "https://github.com/f/awesome-chatgpt-prompts",
  },
  {
    id: "github-awesome-agents",
    name: "Awesome AI Agents",
    type: "github",
    url: "https://github.com/e2b-dev/awesome-ai-agents",
  },
  {
    id: "github-prompt-engineering",
    name: "Prompt Engineering Guide",
    type: "github",
    url: "https://github.com/dair-ai/Prompt-Engineering-Guide",
  },
];

/**
 * 登録済みのスキルソース一覧を返す
 */
export function getSkillSources(): SkillSource[] {
  return [...SKILL_SOURCES];
}

/**
 * 外部ソースからスキル候補を取得する（スケルトン）。
 *
 * 将来的な実装:
 * - GitHub API (`gh api`) でリポジトリの README / ファイルを取得
 * - Web検索で最新のベストプラクティス記事を収集
 * - 取得したテキストをスキルMD形式にパース
 *
 * 現在はスケルトンのみ。実際のAPI呼び出しは未実装。
 */
export async function acquireSkills(
  _query: string,
  _sources?: SkillSource[]
): Promise<AcquireResult> {
  // TODO: 実際のAPI呼び出しを実装
  // 1. gh api repos/{owner}/{repo}/contents/{path} でファイル取得
  // 2. テキストをパースしてスキル候補に変換
  // 3. 既存スキルとの重複チェック（checkDuplicates）
  // 4. 関連度スコアリング

  return {
    candidates: [],
    errors: [
      {
        source: "all",
        message: "スキル自動取得は未実装です。将来のバージョンで実装予定。",
      },
    ],
  };
}

/**
 * GitHubリポジトリからスキルを取得する（スケルトン）。
 *
 * 将来的な実装:
 * - `gh api repos/{owner}/{repo}/contents/` でファイル一覧取得
 * - Markdown ファイルを読み取り
 * - コンテンツをスキル形式にパース
 */
export async function acquireFromGitHub(
  _repoUrl: string
): Promise<SkillCandidate[]> {
  // TODO: gh api を使った実装
  return [];
}

/**
 * Web検索からスキルを取得する（スケルトン）。
 *
 * 将来的な実装:
 * - Web検索APIでベストプラクティス記事を検索
 * - 記事の内容を要約してスキル化
 */
export async function acquireFromWeb(
  _query: string
): Promise<SkillCandidate[]> {
  // TODO: Web検索APIを使った実装
  return [];
}

/**
 * スキル候補をdata/skills/にインストールする（スケルトン）。
 *
 * 将来的な実装:
 * - 候補のスキルをMDファイルとして保存
 * - 既存スキルとの重複チェック
 * - フロントマター自動生成
 */
export async function installSkillCandidate(
  _candidate: SkillCandidate
): Promise<{ success: boolean; skillId?: string; error?: string }> {
  // TODO: saveSkill() を使った実装
  return {
    success: false,
    error: "スキルインストールは未実装です。将来のバージョンで実装予定。",
  };
}
