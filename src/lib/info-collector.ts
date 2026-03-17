/**
 * 情報収集モジュール — 複数ソースからトレンド・スキル・バズ情報を集約
 *
 * 設計思想:
 * - 1から作らない。既存API/OSSの出力を使う
 * - Claudeは「データ解釈・判断」だけに使う
 * - 情報収集はAPI直叩き（トークン消費ゼロ）
 *
 * ソース:
 * 1. Hacker News API（公式・無料・制限なし）— 話題のスキル/手法検知
 * 2. GitHub API — バズっているOSS検知
 * 3. Google Trends API — 未来予測（検索トレンド）※IP制限あり、フォールバック付き
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";

const CACHE_DIR = join(process.cwd(), "data");

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 型定義
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export interface HNStory {
  id: number;
  title: string;
  url?: string;
  score: number;
  by: string;
  time: number;
  descendants: number; // コメント数
}

export interface GitHubTrendingRepo {
  fullName: string;
  description: string;
  stars: number;
  language: string;
  url: string;
  starsToday?: number;
}

export interface TrendingSkill {
  name: string;
  source: "hackernews" | "github" | "google-trends";
  evidence: string;
  score: number; // 話題度（0-100）
  detectedAt: string;
}

export interface InfoCollectorCache {
  hn: { stories: HNStory[]; fetchedAt: string } | null;
  github: { repos: GitHubTrendingRepo[]; fetchedAt: string } | null;
  skills: TrendingSkill[];
  lastUpdatedAt: string;
}

const INFO_CACHE_PATH = join(CACHE_DIR, "info-collector-cache.json");
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6時間

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Hacker News API（公式・無料・制限なし）
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const HN_API = "https://hacker-news.firebaseio.com/v0";

/** HN トップ30記事を取得 */
export async function fetchHNTopStories(limit = 30): Promise<HNStory[]> {
  console.log(`[info] Hacker News トップ${limit}記事を取得中...`);
  try {
    const idsRes = await fetch(`${HN_API}/topstories.json`);
    const ids = (await idsRes.json()) as number[];
    const topIds = ids.slice(0, limit);

    // 並列で記事詳細を取得（5件ずつバッチ）
    const stories: HNStory[] = [];
    for (let i = 0; i < topIds.length; i += 5) {
      const batch = topIds.slice(i, i + 5);
      const results = await Promise.all(
        batch.map(async (id) => {
          const res = await fetch(`${HN_API}/item/${id}.json`);
          return (await res.json()) as HNStory;
        })
      );
      stories.push(...results.filter(Boolean));
    }

    console.log(`[info] HN: ${stories.length}件取得（トップスコア: ${stories[0]?.score}）`);
    return stories;
  } catch (err) {
    console.error("[info] HN取得エラー:", err instanceof Error ? err.message : err);
    return [];
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// GitHub Trending（公式API経由）
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** GitHub で今週作成されたスター数上位リポジトリを取得 */
export async function fetchGitHubTrending(limit = 15): Promise<GitHubTrendingRepo[]> {
  console.log(`[info] GitHub Trending リポジトリを取得中...`);
  try {
    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const res = await fetch(
      `https://api.github.com/search/repositories?q=created:>${oneWeekAgo}&sort=stars&order=desc&per_page=${limit}`,
      { headers: { Accept: "application/vnd.github.v3+json" } }
    );

    if (!res.ok) {
      console.error(`[info] GitHub API エラー (${res.status})`);
      return [];
    }

    const data = (await res.json()) as {
      items: {
        full_name: string;
        description: string;
        stargazers_count: number;
        language: string;
        html_url: string;
      }[];
    };

    const repos: GitHubTrendingRepo[] = data.items.map((r) => ({
      fullName: r.full_name,
      description: r.description || "",
      stars: r.stargazers_count,
      language: r.language || "unknown",
      url: r.html_url,
    }));

    console.log(`[info] GitHub: ${repos.length}件取得（トップ: ${repos[0]?.fullName} ★${repos[0]?.stars}）`);
    return repos;
  } catch (err) {
    console.error("[info] GitHub取得エラー:", err instanceof Error ? err.message : err);
    return [];
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// トレンドスキル抽出（キーワードベース・LLM不要）
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** HN記事タイトルとGitHubリポジトリから話題のスキル/手法を抽出 */
export function extractTrendingSkills(
  hnStories: HNStory[],
  githubRepos: GitHubTrendingRepo[]
): TrendingSkill[] {
  const now = new Date().toISOString();
  const skills: TrendingSkill[] = [];

  // テック系キーワードパターン（スキル/手法/ツール検知用）
  const techPatterns: { pattern: RegExp; name: string }[] = [
    { pattern: /\bvibe\s*cod(?:ing|e)\b/i, name: "Vibe Coding" },
    { pattern: /\bMCP\b/i, name: "MCP (Model Context Protocol)" },
    { pattern: /\bClaude\s*Code\b/i, name: "Claude Code" },
    { pattern: /\bCursor\b/i, name: "Cursor (AI IDE)" },
    { pattern: /\bDevin\b/i, name: "Devin (AI Agent)" },
    { pattern: /\bv0\b/i, name: "v0 (Vercel AI)" },
    { pattern: /\bLLM\b/i, name: "LLM" },
    { pattern: /\bRAG\b/i, name: "RAG (Retrieval-Augmented Generation)" },
    { pattern: /\bAgent(?:s|ic)?\b/i, name: "AI Agents" },
    { pattern: /\bMoE\b/i, name: "Mixture of Experts" },
    { pattern: /\bfine.?tun/i, name: "Fine-tuning" },
    { pattern: /\bopen.?source\s+(?:AI|LLM|model)/i, name: "Open Source AI" },
    { pattern: /\brust\b/i, name: "Rust" },
    { pattern: /\bzig\b/i, name: "Zig" },
    { pattern: /\bDeno\b/i, name: "Deno" },
    { pattern: /\bBun\b/i, name: "Bun" },
    { pattern: /\bSvelte\b/i, name: "Svelte" },
    { pattern: /\bSolid(?:JS)?\b/i, name: "SolidJS" },
    { pattern: /\bHTMX\b/i, name: "HTMX" },
    { pattern: /\bWebAssembly|WASM\b/i, name: "WebAssembly" },
    { pattern: /\bWeb\s*GPU\b/i, name: "WebGPU" },
    { pattern: /\bself.?host/i, name: "Self-hosting" },
    { pattern: /\blocal.?first/i, name: "Local-first" },
    { pattern: /\bedge\s*(?:computing|function)/i, name: "Edge Computing" },
    { pattern: /\bCI\/?CD\b/i, name: "CI/CD" },
    { pattern: /\bTDD\b/i, name: "TDD (Test-Driven Development)" },
  ];

  // HNから検知
  for (const story of hnStories) {
    for (const tp of techPatterns) {
      if (tp.pattern.test(story.title)) {
        const existing = skills.find((s) => s.name === tp.name && s.source === "hackernews");
        if (existing) {
          existing.score = Math.min(100, existing.score + Math.round(story.score / 10));
          existing.evidence += ` / ${story.title.slice(0, 60)}`;
        } else {
          skills.push({
            name: tp.name,
            source: "hackernews",
            evidence: `HN: "${story.title.slice(0, 80)}" (score: ${story.score}, comments: ${story.descendants})`,
            score: Math.min(100, Math.round(story.score / 5)),
            detectedAt: now,
          });
        }
      }
    }
  }

  // GitHubから検知
  for (const repo of githubRepos) {
    const text = `${repo.fullName} ${repo.description}`;
    for (const tp of techPatterns) {
      if (tp.pattern.test(text)) {
        const existing = skills.find((s) => s.name === tp.name && s.source === "github");
        if (existing) {
          existing.score = Math.min(100, existing.score + Math.round(repo.stars / 100));
        } else {
          skills.push({
            name: tp.name,
            source: "github",
            evidence: `GitHub: ${repo.fullName} — "${repo.description.slice(0, 80)}" (★${repo.stars})`,
            score: Math.min(100, Math.round(repo.stars / 50)),
            detectedAt: now,
          });
        }
      }
    }
  }

  // スコア降順でソート
  return skills.sort((a, b) => b.score - a.score);
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// キャッシュ
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export function loadInfoCache(): InfoCollectorCache | null {
  try {
    if (!existsSync(INFO_CACHE_PATH)) return null;
    const raw = readFileSync(INFO_CACHE_PATH, "utf-8");
    const cache = JSON.parse(raw) as InfoCollectorCache;
    const age = Date.now() - new Date(cache.lastUpdatedAt).getTime();
    if (age > CACHE_TTL_MS) return null;
    return cache;
  } catch {
    return null;
  }
}

export function saveInfoCache(cache: InfoCollectorCache): void {
  try {
    writeFileSync(INFO_CACHE_PATH, JSON.stringify(cache, null, 2), "utf-8");
  } catch (err) {
    console.error("[info] キャッシュ保存エラー:", err instanceof Error ? err.message : err);
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// メイン: 全ソースから情報収集
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/**
 * 全ソースから情報を収集し、話題のスキル/手法を抽出する
 * @returns 検出されたトレンドスキル一覧
 */
export async function collectAllInfo(): Promise<InfoCollectorCache> {
  console.log("\n[info] ━━━ 情報収集開始 ━━━");

  // キャッシュ確認
  const cached = loadInfoCache();
  if (cached) {
    console.log(`[info] キャッシュ有効（${cached.skills.length}スキル検出済み）。スキップ`);
    return cached;
  }

  // 並列で全ソースから取得
  const [hnStories, githubRepos] = await Promise.all([
    fetchHNTopStories(30),
    fetchGitHubTrending(15),
  ]);

  // スキル抽出
  const skills = extractTrendingSkills(hnStories, githubRepos);

  console.log(`[info] 検出されたトレンドスキル: ${skills.length}件`);
  for (const s of skills.slice(0, 5)) {
    console.log(`  [${s.source}] ${s.name} (score: ${s.score}) — ${s.evidence.slice(0, 80)}`);
  }

  const cache: InfoCollectorCache = {
    hn: hnStories.length > 0 ? { stories: hnStories, fetchedAt: new Date().toISOString() } : null,
    github: githubRepos.length > 0 ? { repos: githubRepos, fetchedAt: new Date().toISOString() } : null,
    skills,
    lastUpdatedAt: new Date().toISOString(),
  };

  saveInfoCache(cache);
  console.log("[info] ━━━ 情報収集完了 ━━━\n");
  return cache;
}

/**
 * auto-devのtrendContextに注入するための文字列を生成
 * trend-analyzerのbuildTrendContext()と組み合わせて使う
 */
export function buildInfoContext(): string {
  const cache = loadInfoCache();
  if (!cache || cache.skills.length === 0) return "";

  const skillLines = cache.skills
    .slice(0, 8)
    .map((s) => `- **${s.name}** (score: ${s.score}, source: ${s.source}): ${s.evidence.slice(0, 100)}`)
    .join("\n");

  const hnLines = cache.hn?.stories
    .slice(0, 5)
    .map((s) => `- "${s.title}" (score: ${s.score}, comments: ${s.descendants})`)
    .join("\n") || "（データなし）";

  const ghLines = cache.github?.repos
    .slice(0, 5)
    .map((r) => `- ${r.fullName} — "${r.description.slice(0, 60)}" (★${r.stars}, ${r.language})`)
    .join("\n") || "（データなし）";

  return `
## 今話題のスキル・手法（Hacker News + GitHub Trending から自動検出）
${skillLines}

## Hacker News トップ記事（テック業界の今の関心）
${hnLines}

## GitHub 今週のトレンドリポジトリ
${ghLines}

**上記のトレンドを踏まえてリサーチすること。特に話題のスキル/手法に関連するアプリのアイデアを優先する。**
`;
}
