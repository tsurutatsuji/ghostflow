/**
 * Xバズパターン自動取得 → アイデア自動生成モジュール
 *
 * X（Twitter）APIでバズっているアプリ系投稿を取得し、
 * 8つのパターンに分類 → Claudeでアイデアを自動生成する。
 *
 * API予算: 月10,000回の制限内（1日6回検索 × 30日 = 180回で余裕）
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import { spawnSync } from "child_process";

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 型定義
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** 8つのバズパターン */
export type BuzzPattern =
  | "visual-app"
  | "ai-bot-results"
  | "before-after"
  | "free-giveaway"
  | "story-driven"
  | "data-proof"
  | "tutorial"
  | "controversial";

export interface BuzzPost {
  id: string;
  text: string;
  authorUsername: string;
  likes: number;
  replies: number;
  impressions: number;
  hasMedia: boolean;
  createdAt: string;
  patterns: BuzzPattern[];
  lang: "ja" | "en" | "unknown";
}

export interface PatternStat {
  pattern: BuzzPattern;
  count: number;
  percentage: number;
  topPost: { text: string; likes: number } | null;
}

export interface TrendCache {
  fetchedAt: string;
  posts: BuzzPost[];
  patternStats: PatternStat[];
  totalPosts: number;
  queryIndex: number; // 次に使うクエリのインデックス（ローテーション）
}

export interface GeneratedIdea {
  id: string;
  title: string;
  description: string;
  source: "trend-analysis";
  addedAt: string;
  basedOnPattern: BuzzPattern;
  inspirationPost?: string;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 定数
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const TREND_CACHE_PATH = join(process.cwd(), "data", "trend-cache.json");
const IDEAS_PATH = join(process.cwd(), "data", "ideas.json");

/** キャッシュ有効期間（12時間） */
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

/** 検索クエリ（日英6パターンをローテーション） */
const SEARCH_QUERIES = [
  '"built this" (app OR tool OR dashboard) has:media -is:retweet',
  '"AIが作った" (アプリ OR ツール) has:media -is:retweet',
  '"just launched" (app OR saas) has:media -is:retweet',
  '"made with AI" has:media -is:retweet',
  '"需要ある" (アプリ OR ツール OR bot) -is:retweet',
  '"would you use" (app OR tool) has:media -is:retweet',
];

/** 最低いいね数（ノイズ除去） */
const MIN_LIKES = 10;

/** 1回の検索で取得する最大件数 */
const MAX_RESULTS = 20;

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// パターン分類（LLM不要・キーワード判定）
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

interface PatternRule {
  pattern: BuzzPattern;
  keywords: RegExp[];
}

const PATTERN_RULES: PatternRule[] = [
  {
    pattern: "visual-app",
    keywords: [
      /dashboard/i, /UI/i, /デザイン/i, /画面/i, /見た目/i,
      /beautiful/i, /design/i, /interface/i, /ダッシュボード/i,
      /screenshot/i, /スクショ/i, /mockup/i, /モックアップ/i,
    ],
  },
  {
    pattern: "ai-bot-results",
    keywords: [
      /稼い[だで]/i, /\$\d+/i, /収益/i, /売上/i, /profit/i,
      /earned/i, /revenue/i, /income/i, /bot.*稼/i, /自動.*収入/i,
      /made \$\d+/i, /寝てる間/i, /while.*sleep/i,
    ],
  },
  {
    pattern: "before-after",
    keywords: [
      /before.*after/i, /ビフォー.*アフター/i, /変化/i,
      /before\s*→/i, /→\s*after/i, /比較/i, /改善/i,
    ],
  },
  {
    pattern: "free-giveaway",
    keywords: [
      /無料/i, /0円/i, /配[るろ]/i, /欲しい人/i, /free/i,
      /giveaway/i, /giving away/i, /for free/i, /タダ/i,
    ],
  },
  {
    pattern: "story-driven",
    keywords: [
      /ヶ月前/i, /年前/i, /ストーリー/i, /失敗/i, /成功/i,
      /journey/i, /months ago/i, /story/i, /started from/i,
      /0円だった/i, /from zero/i, /from nothing/i,
    ],
  },
  {
    pattern: "data-proof",
    keywords: [
      /万ユーザー/i, /突破/i, /実績/i, /数字/i, /users/i,
      /reached/i, /hit \d+/i, /MRR/i, /ARR/i, /DAU/i,
      /\d+k users/i, /\d+万/i, /milestone/i,
    ],
  },
  {
    pattern: "tutorial",
    keywords: [
      /方法/i, /やり方/i, /手順/i, /tutorial/i, /how to/i,
      /step by step/i, /ステップ/i, /自動化する方法/i,
      /guide/i, /解説/i, /教え/i,
    ],
  },
  {
    pattern: "controversial",
    keywords: [
      /いらない/i, /終わり/i, /死んだ/i, /不要/i, /obsolete/i,
      /is dead/i, /don't need/i, /overrated/i, /unpopular opinion/i,
      /賛否/i, /議論/i, /controversial/i,
    ],
  },
];

/**
 * テキストからバズパターンを分類（キーワードマッチ）
 * 複数パターンに該当する場合は全て返す
 */
export function classifyPatterns(text: string): BuzzPattern[] {
  const matched: BuzzPattern[] = [];
  for (const rule of PATTERN_RULES) {
    if (rule.keywords.some((kw) => kw.test(text))) {
      matched.push(rule.pattern);
    }
  }
  return matched;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// X API でバズ投稿を取得
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/**
 * X APIでバズ投稿を検索（Node.js fetchを使用 — Windows UTF-8問題回避）
 * Basic プランの Recent Search を使用
 */
export async function fetchBuzzPosts(queryIndex: number): Promise<{ posts: BuzzPost[]; nextQueryIndex: number }> {
  const query = SEARCH_QUERIES[queryIndex % SEARCH_QUERIES.length];
  const nextQueryIndex = (queryIndex + 1) % SEARCH_QUERIES.length;

  console.log(`[trend] X API検索: "${query.slice(0, 50)}..." (クエリ ${queryIndex + 1}/${SEARCH_QUERIES.length})`);

  const bearerToken = process.env.TWITTER_BEARER_TOKEN;
  if (!bearerToken) {
    console.error("[trend] TWITTER_BEARER_TOKEN が設定されていません");
    return { posts: [], nextQueryIndex };
  }

  try {
    const params = new URLSearchParams({
      query,
      max_results: String(MAX_RESULTS),
      "tweet.fields": "public_metrics,created_at,author_id,lang,attachments",
      expansions: "author_id",
      "user.fields": "username",
    });

    const res = await fetch(
      `https://api.twitter.com/2/tweets/search/recent?${params.toString()}`,
      {
        headers: { Authorization: `Bearer ${bearerToken}` },
      }
    );

    if (res.status === 429) {
      console.warn("[trend] X API レート制限（429）。次のサイクルでリトライ");
      return { posts: [], nextQueryIndex };
    }

    if (!res.ok) {
      const errBody = await res.text();
      console.error(`[trend] X API エラー (${res.status}): ${errBody.slice(0, 200)}`);
      return { posts: [], nextQueryIndex };
    }

    const data = await res.json() as {
      data?: {
        id: string;
        text: string;
        author_id: string;
        public_metrics?: { like_count: number; reply_count: number; impression_count: number };
        created_at?: string;
        lang?: string;
        attachments?: { media_keys?: string[] };
      }[];
      includes?: { users?: { id: string; username: string }[] };
    };

    if (!data.data || data.data.length === 0) {
      console.log("[trend] 検索結果 0件");
      return { posts: [], nextQueryIndex };
    }

    // ユーザー名のマッピング
    const userMap = new Map<string, string>();
    if (data.includes?.users) {
      for (const u of data.includes.users) {
        userMap.set(u.id, u.username);
      }
    }

    // いいね数でフィルタ + BuzzPost に変換
    const posts: BuzzPost[] = data.data
      .filter((t) => (t.public_metrics?.like_count ?? 0) >= MIN_LIKES)
      .map((t) => {
        const metrics = t.public_metrics ?? { like_count: 0, reply_count: 0, impression_count: 0 };
        const text = t.text;
        const lang = detectLang(text);

        return {
          id: t.id,
          text,
          authorUsername: userMap.get(t.author_id) ?? "unknown",
          likes: metrics.like_count,
          replies: metrics.reply_count,
          impressions: metrics.impression_count,
          hasMedia: !!t.attachments?.media_keys?.length,
          createdAt: t.created_at ?? new Date().toISOString(),
          patterns: classifyPatterns(text),
          lang,
        };
      })
      .sort((a, b) => b.likes - a.likes); // いいね数降順

    console.log(`[trend] ${data.data.length}件取得 → ${posts.length}件がいいね${MIN_LIKES}以上`);
    return { posts, nextQueryIndex };
  } catch (err) {
    console.error("[trend] X API 通信エラー:", err instanceof Error ? err.message : err);
    return { posts: [], nextQueryIndex };
  }
}

/** 簡易言語判定（日本語文字があれば ja） */
function detectLang(text: string): "ja" | "en" | "unknown" {
  if (/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/.test(text)) return "ja";
  if (/^[a-zA-Z0-9\s.,!?'"@#$%&*()[\]{}<>:;\-+=/\\|~`^]+$/.test(text)) return "en";
  return "unknown";
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// パターン統計
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** バズ投稿からパターンごとの統計を計算 */
export function calcPatternStats(posts: BuzzPost[]): PatternStat[] {
  const allPatterns: BuzzPattern[] = [
    "visual-app", "ai-bot-results", "before-after", "free-giveaway",
    "story-driven", "data-proof", "tutorial", "controversial",
  ];

  // パターンごとの投稿を集計
  const patternPosts = new Map<BuzzPattern, BuzzPost[]>();
  for (const p of allPatterns) {
    patternPosts.set(p, []);
  }
  for (const post of posts) {
    for (const pat of post.patterns) {
      patternPosts.get(pat)?.push(post);
    }
  }

  const total = posts.length || 1; // ゼロ除算防止

  return allPatterns
    .map((pattern) => {
      const pPosts = patternPosts.get(pattern) ?? [];
      const topPost = pPosts.length > 0
        ? { text: pPosts[0].text.slice(0, 100), likes: pPosts[0].likes }
        : null;
      return {
        pattern,
        count: pPosts.length,
        percentage: Math.round((pPosts.length / total) * 100),
        topPost,
      };
    })
    .sort((a, b) => b.count - a.count);
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// キャッシュ
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** キャッシュを読み込む（存在しない or 有効期限切れなら null） */
export function loadTrendCache(): TrendCache | null {
  try {
    if (!existsSync(TREND_CACHE_PATH)) return null;
    const raw = readFileSync(TREND_CACHE_PATH, "utf-8");
    const cache = JSON.parse(raw) as TrendCache;

    const age = Date.now() - new Date(cache.fetchedAt).getTime();
    if (age > CACHE_TTL_MS) {
      console.log(`[trend] キャッシュ期限切れ（${Math.round(age / 3600000)}時間経過）`);
      return null;
    }
    return cache;
  } catch {
    return null;
  }
}

/** キャッシュを保存 */
export function saveTrendCache(cache: TrendCache): void {
  try {
    writeFileSync(TREND_CACHE_PATH, JSON.stringify(cache, null, 2), "utf-8");
    console.log(`[trend] キャッシュ保存完了: ${cache.posts.length}件`);
  } catch (err) {
    console.error("[trend] キャッシュ保存エラー:", err instanceof Error ? err.message : err);
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Claude でアイデア自動生成
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** パターン統計 + 上位投稿を元に Claude でアイデアを3つ生成 */
export function generateIdeasFromTrends(
  patternStats: PatternStat[],
  topPosts: BuzzPost[],
): GeneratedIdea[] {
  const topStatsText = patternStats
    .filter((s) => s.count > 0)
    .slice(0, 5)
    .map((s) => `- ${s.pattern}: ${s.percentage}%（${s.count}件）${s.topPost ? ` — 例: 「${s.topPost.text}」(いいね${s.topPost.likes})` : ""}`)
    .join("\n");

  const topPostsText = topPosts
    .slice(0, 5)
    .map((p) => `- @${p.authorUsername}: 「${p.text.slice(0, 120)}」(いいね${p.likes}, パターン: ${p.patterns.join(",")})`)
    .join("\n");

  const dominantPattern = patternStats[0]?.pattern ?? "visual-app";

  const prompt = `あなたはアプリ企画の専門家です。
Xでバズっているアプリ系投稿のパターンを分析した結果を元に、
「今作るべきアプリ」のアイデアを3つ提案してください。

## Xでバズっているパターン（実データ）
${topStatsText}

## 上位投稿の例
${topPostsText}

## 最重要ルール: ビジュアル映え必須
**「スクショ4枚でXのタイムラインを止められるか？」が全て。**
バズるかどうかは「何を作るか」の時点で決まる。ビジュアルが映えないアプリは絶対に提案するな。

### バズるアプリの条件（全て満たすこと）
- **ダッシュボード系 or リアルタイム可視化**（データが流れている、何かが動いている感じ）
- **SF感のあるUI**（ダーク背景 + ネオンカラー + 流動的アニメーション）
- **一目で「すごい」と分かるスクショが撮れる**（地味なCLIツール・バックエンド系は却下）
- **「AIが勝手に○○している様子」が見える**（自動化の可視化）

### バズった実例
- 「7つのClaude Codeエージェントが3Dで動いている様子」→ いいね217 / ブックマーク118
- 「20歳がVibe Codingで10日で作ったOSS」（きれいなUI）→ いいね3,574 / ブックマーク3,605

## その他のルール
- 各アイデアは「${dominantPattern}」パターンを意識すること（今最もバズっているパターン）
- 個人開発者が1人で1〜3日で作れる規模であること
- AIを活用するアプリであること（Claude API / OpenAI API 等）
- 日英両方で展開できるアプリであること
- 需要検証しやすい（モックアップ画像でX投稿→反応が見れる）アプリであること
- 既存の有名アプリと被らない、ニッチだが需要があるアイデアにすること

## 出力（JSON配列のみ。他のテキスト不要）
\`\`\`json
[
  {
    "title": "アプリ名（英語）",
    "description": "何をするアプリか（日本語で2〜3文）。ターゲットユーザーと主要機能を含める。",
    "basedOnPattern": "${dominantPattern}"
  },
  ...
]
\`\`\`
JSONの前後に説明文やマークダウンを付けないでください。`;

  console.log("[trend] Claude でアイデア生成中...");

  try {
    const result = spawnSync("claude", [
      "-p", "-",
      "--model", "sonnet",
      "--output-format", "text",
      "--dangerously-skip-permissions",
    ], {
      input: Buffer.from(prompt, "utf-8"),
      timeout: 3 * 60 * 1000,
      maxBuffer: 5 * 1024 * 1024,
      env: {
        ...process.env,
        CLAUDE_CODE_GIT_BASH_PATH: process.env.CLAUDE_CODE_GIT_BASH_PATH || String.raw`D:\Git\bin\bash.exe`,
        PYTHONIOENCODING: "utf-8",
        LANG: "ja_JP.UTF-8",
      },
    });

    const stdout = result.stdout ? Buffer.from(result.stdout).toString("utf-8").trim() : "";
    if (!stdout) {
      console.error("[trend] Claude CLI 出力なし");
      return [];
    }

    // JSON抽出（```json ... ``` のフェンスがある場合も対応）
    const jsonMatch = stdout.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      console.error("[trend] JSON解析失敗:", stdout.slice(0, 200));
      return [];
    }

    const raw = JSON.parse(jsonMatch[0]) as {
      title: string;
      description: string;
      basedOnPattern?: BuzzPattern;
    }[];

    const now = new Date().toISOString();
    return raw.map((item, i) => ({
      id: `trend-${Date.now()}-${i}`,
      title: item.title,
      description: item.description,
      source: "trend-analysis" as const,
      addedAt: now,
      basedOnPattern: (item.basedOnPattern as BuzzPattern) ?? dominantPattern,
    }));
  } catch (err) {
    console.error("[trend] アイデア生成エラー:", err instanceof Error ? err.message : err);
    return [];
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ideas.json への追加（重複チェック付き）
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** トレンドから生成されたアイデアを ideas.json に追加（重複チェック） */
export function appendIdeasToFile(newIdeas: GeneratedIdea[]): number {
  if (newIdeas.length === 0) return 0;

  let existing: { id: string; title: string; description: string; source?: string; addedAt?: string }[] = [];
  try {
    if (existsSync(IDEAS_PATH)) {
      existing = JSON.parse(readFileSync(IDEAS_PATH, "utf-8"));
    }
  } catch {
    existing = [];
  }

  // 重複チェック: タイトルが完全一致 or 部分一致（前半50%が一致）するものは除外
  const existingTitles = existing.map((e) => e.title.toLowerCase());
  const unique = newIdeas.filter((idea) => {
    const lower = idea.title.toLowerCase();
    return !existingTitles.some((et) => et === lower || et.includes(lower.slice(0, lower.length / 2)));
  });

  if (unique.length === 0) {
    console.log("[trend] 重複のため追加なし");
    return 0;
  }

  // ideas.json に追加（basedOnPattern は ideas.json のスキーマに含めない — source で判別可能）
  const toAdd = unique.map((idea) => ({
    id: idea.id,
    title: idea.title,
    description: idea.description,
    source: idea.source,
    addedAt: idea.addedAt,
  }));

  const merged = [...existing, ...toAdd];
  writeFileSync(IDEAS_PATH, JSON.stringify(merged, null, 2), "utf-8");
  console.log(`[trend] ${toAdd.length}件のアイデアを ideas.json に追加（合計${merged.length}件）`);
  return toAdd.length;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// トレンドコンテキスト生成（auto-dev の trendContext 用）
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/** キャッシュから trendContext 文字列を生成（problem-discovery プロンプトに注入） */
export function buildTrendContext(): string {
  const cache = loadTrendCache();
  if (!cache || cache.posts.length === 0) {
    return ""; // キャッシュなし → 空文字（従来のtrendContextにフォールバック）
  }

  const statsText = cache.patternStats
    .filter((s) => s.count > 0)
    .slice(0, 5)
    .map((s) => `- ${patternLabel(s.pattern)}: ${s.percentage}%（${s.count}件）`)
    .join("\n");

  const topPostsText = cache.posts
    .slice(0, 3)
    .map((p, i) => `${i + 1}. 「${p.text.slice(0, 100)}」(いいね${p.likes})`)
    .join("\n");

  return `
## Xでバズっているアプリのパターン（実データ — ${new Date(cache.fetchedAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}取得）
${statsText}

上位投稿の例:
${topPostsText}

**このトレンドを踏まえてリサーチすること。特に上位パターンに合致するアプリのアイデアを優先的に検討する。**
`;
}

/** パターン名の日本語ラベル */
function patternLabel(pattern: BuzzPattern): string {
  const labels: Record<BuzzPattern, string> = {
    "visual-app": "ビジュアル特化（きれいなUI/ダッシュボード）",
    "ai-bot-results": "AI bot結果表示（自動で稼いだ系）",
    "before-after": "ビフォーアフター比較",
    "free-giveaway": "無料配布（欲しい人いる？系）",
    "story-driven": "ストーリー（失敗→成功）",
    "data-proof": "データ証明（数字で実績）",
    "tutorial": "チュートリアル（やり方公開）",
    "controversial": "炎上・賛否両論",
  };
  return labels[pattern];
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// メインエントリポイント（auto-dev から呼ばれる）
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/**
 * トレンド分析の全フロー実行
 * 1. キャッシュ確認 → 有効ならスキップ
 * 2. X APIでバズ投稿取得
 * 3. パターン分類
 * 4. Claudeでアイデア生成
 * 5. ideas.json に追加
 * 6. キャッシュ保存
 *
 * @returns 追加されたアイデア数
 */
export async function runTrendAnalysis(): Promise<number> {
  console.log("\n[trend] ━━━ トレンド分析開始 ━━━");

  // 1. キャッシュ確認
  const existingCache = loadTrendCache();
  if (existingCache) {
    console.log(`[trend] キャッシュ有効（${existingCache.posts.length}件, ${new Date(existingCache.fetchedAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}取得）。スキップ`);
    return 0;
  }

  // 前回のクエリインデックスを取得（ローテーション用）
  let queryIndex = 0;
  try {
    if (existsSync(TREND_CACHE_PATH)) {
      const old = JSON.parse(readFileSync(TREND_CACHE_PATH, "utf-8")) as TrendCache;
      queryIndex = old.queryIndex ?? 0;
    }
  } catch {
    // 初回起動
  }

  // 2. X APIでバズ投稿取得
  const { posts, nextQueryIndex } = await fetchBuzzPosts(queryIndex);

  if (posts.length === 0) {
    console.log("[trend] 投稿取得0件。キャッシュを空で保存して次回へ");
    saveTrendCache({
      fetchedAt: new Date().toISOString(),
      posts: [],
      patternStats: [],
      totalPosts: 0,
      queryIndex: nextQueryIndex,
    });
    return 0;
  }

  // 3. パターン分類（すでに fetchBuzzPosts 内で classifyPatterns 済み）
  const patternStats = calcPatternStats(posts);
  console.log("[trend] パターン統計:");
  for (const s of patternStats.filter((s) => s.count > 0)) {
    console.log(`  ${patternLabel(s.pattern)}: ${s.percentage}% (${s.count}件)`);
  }

  // 4. キャッシュ保存（アイデア生成前に保存 — 失敗してもデータは残る）
  const cache: TrendCache = {
    fetchedAt: new Date().toISOString(),
    posts,
    patternStats,
    totalPosts: posts.length,
    queryIndex: nextQueryIndex,
  };
  saveTrendCache(cache);

  // 5. Claudeでアイデア生成
  const ideas = generateIdeasFromTrends(patternStats, posts);
  if (ideas.length === 0) {
    console.log("[trend] アイデア生成0件");
    return 0;
  }

  // 6. ideas.json に追加
  const addedCount = appendIdeasToFile(ideas);

  console.log(`[trend] ━━━ トレンド分析完了: ${addedCount}件追加 ━━━\n`);
  return addedCount;
}
