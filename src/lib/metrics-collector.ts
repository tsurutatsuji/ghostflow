/**
 * メトリクス収集・キャッシュ・差分計算モジュール
 *
 * 外部サービス（GitHub / X / 手動入力）からメトリクスを収集し、
 * ファイルキャッシュで差分検知を行う。
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";

const CACHE_PATH = join(process.cwd(), "data", "metrics-cache.json");
const SETTINGS_PATH = join(process.cwd(), "data", "settings.json");
const STATE_PATH = join(process.cwd(), "data", "auto-dev-state.json");
const GHOSTFLOW_URL = "http://localhost:3000";

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 型定義
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export interface MetricsSnapshot {
  collectedAt: string; // ISO
  github: {
    repos: { name: string; stars: number; forks: number; url: string }[];
    totalStars: number;
  };
  twitter: {
    totalLikes: number;
    totalReplies: number;
    totalImpressions: number;
    recentPosts: {
      id: string;
      text: string;
      likes: number;
      replies: number;
      impressions: number;
      postedAt: string;
    }[];
  };
  revenue: {
    total: number;
    currency: string;
    sources: { name: string; amount: number }[];
  };
  installs: {
    total: number;
    sources: { name: string; count: number; url?: string }[];
  };
}

export interface MetricsDelta {
  field: string;
  previous: number;
  current: number;
  change: number;
  changePercent: number;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 設定読み込み
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

interface Settings {
  discordWebhookUrl?: string;
  githubUsername?: string;
  revenue?: {
    total: number;
    currency?: string;
    sources?: { name: string; amount: number }[];
  };
  installs?: {
    total: number;
    sources?: { name: string; count: number; url?: string }[];
  };
}

function loadSettings(): Settings {
  try {
    return JSON.parse(readFileSync(SETTINGS_PATH, "utf-8"));
  } catch {
    return {};
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// GitHub メトリクス
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

async function fetchGitHubMetrics(
  username: string
): Promise<MetricsSnapshot["github"]> {
  try {
    const res = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=updated`,
      {
        headers: {
          Accept: "application/vnd.github.v3+json",
          "User-Agent": "GhostFlow-Metrics",
        },
      }
    );
    if (!res.ok) {
      console.log(`[metrics] GitHub API error: ${res.status}`);
      return { repos: [], totalStars: 0 };
    }
    const repos = (await res.json()) as {
      name: string;
      stargazers_count: number;
      forks_count: number;
      html_url: string;
      fork: boolean;
    }[];

    // fork でないリポジトリのみ
    const ownRepos = repos
      .filter((r) => !r.fork)
      .map((r) => ({
        name: r.name,
        stars: r.stargazers_count,
        forks: r.forks_count,
        url: r.html_url,
      }))
      .sort((a, b) => b.stars - a.stars);

    const totalStars = ownRepos.reduce((s, r) => s + r.stars, 0);
    return { repos: ownRepos, totalStars };
  } catch (err) {
    console.log(
      `[metrics] GitHub fetch error: ${err instanceof Error ? err.message : err}`
    );
    return { repos: [], totalStars: 0 };
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// X (Twitter) メトリクス
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

async function fetchTwitterMetrics(): Promise<MetricsSnapshot["twitter"]> {
  const result: MetricsSnapshot["twitter"] = {
    totalLikes: 0,
    totalReplies: 0,
    totalImpressions: 0,
    recentPosts: [],
  };

  // auto-dev-state.json から全 tweetId を収集
  try {
    if (!existsSync(STATE_PATH)) return result;
    const state = JSON.parse(readFileSync(STATE_PATH, "utf-8"));
    const allPosts: { tweetId: string; lang: string; postedAt: string }[] = [];

    for (const project of state.activeProjects || []) {
      for (const post of project.validationPosts || []) {
        if (post.tweetId) {
          allPosts.push({
            tweetId: post.tweetId,
            lang: post.lang,
            postedAt: post.postedAt,
          });
        }
      }
    }

    // 直近20件まで取得（API負荷軽減）
    const recentPosts = allPosts
      .sort(
        (a, b) =>
          new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime()
      )
      .slice(0, 20);

    for (const post of recentPosts) {
      try {
        const res = await fetch(
          `${GHOSTFLOW_URL}/api/twitter?tweetId=${post.tweetId}`
        );
        if (!res.ok) continue;
        const data = (await res.json()) as {
          public_metrics?: {
            like_count: number;
            reply_count: number;
            impression_count: number;
          };
          text?: string;
          created_at?: string;
        };

        const metrics = data.public_metrics;
        if (metrics) {
          const likes = metrics.like_count || 0;
          const replies = metrics.reply_count || 0;
          const impressions = metrics.impression_count || 0;

          result.totalLikes += likes;
          result.totalReplies += replies;
          result.totalImpressions += impressions;

          result.recentPosts.push({
            id: post.tweetId,
            text: (data.text || "").slice(0, 100),
            likes,
            replies,
            impressions,
            postedAt: data.created_at || post.postedAt,
          });
        }
      } catch {
        // 個別の取得失敗は無視
      }
    }
  } catch (err) {
    console.log(
      `[metrics] Twitter fetch error: ${err instanceof Error ? err.message : err}`
    );
  }

  return result;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// キャッシュ操作
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export function loadCachedMetrics(): MetricsSnapshot | null {
  try {
    if (!existsSync(CACHE_PATH)) return null;
    return JSON.parse(readFileSync(CACHE_PATH, "utf-8"));
  } catch {
    return null;
  }
}

export function saveCachedMetrics(snapshot: MetricsSnapshot): void {
  writeFileSync(CACHE_PATH, JSON.stringify(snapshot, null, 2), "utf-8");
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 差分計算
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export function calcDelta(
  prev: MetricsSnapshot | null,
  current: MetricsSnapshot
): MetricsDelta[] {
  if (!prev) return [];

  const deltas: MetricsDelta[] = [];

  const fields: { field: string; prevVal: number; curVal: number }[] = [
    {
      field: "GitHub Stars",
      prevVal: prev.github.totalStars,
      curVal: current.github.totalStars,
    },
    {
      field: "X いいね合計",
      prevVal: prev.twitter.totalLikes,
      curVal: current.twitter.totalLikes,
    },
    {
      field: "X 返信合計",
      prevVal: prev.twitter.totalReplies,
      curVal: current.twitter.totalReplies,
    },
    {
      field: "X インプレッション",
      prevVal: prev.twitter.totalImpressions,
      curVal: current.twitter.totalImpressions,
    },
    {
      field: "収益",
      prevVal: prev.revenue.total,
      curVal: current.revenue.total,
    },
    {
      field: "インストール数",
      prevVal: prev.installs.total,
      curVal: current.installs.total,
    },
  ];

  for (const { field, prevVal, curVal } of fields) {
    const change = curVal - prevVal;
    if (change !== 0) {
      deltas.push({
        field,
        previous: prevVal,
        current: curVal,
        change,
        changePercent: prevVal > 0 ? Math.round((change / prevVal) * 100) : 0,
      });
    }
  }

  return deltas;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 通知テキスト生成
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export function formatDeltaNotification(deltas: MetricsDelta[]): string {
  if (deltas.length === 0) return "";

  const lines = deltas.map((d) => {
    const arrow = d.change > 0 ? "↑" : "↓";
    const sign = d.change > 0 ? "+" : "";
    return `${d.field}: ${d.previous} → ${d.current} (${sign}${d.change} ${arrow})`;
  });

  return `📊 GhostFlow メトリクス更新\n${lines.join("\n")}`;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// メイン: 全メトリクス収集
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export async function collectAllMetrics(): Promise<MetricsSnapshot> {
  const settings = loadSettings();

  // GitHub
  const github = settings.githubUsername
    ? await fetchGitHubMetrics(settings.githubUsername)
    : { repos: [], totalStars: 0 };

  // X (Twitter)
  const twitter = await fetchTwitterMetrics();

  // Revenue（手動入力 from settings）
  const revenue: MetricsSnapshot["revenue"] = {
    total: settings.revenue?.total || 0,
    currency: settings.revenue?.currency || "JPY",
    sources: settings.revenue?.sources || [],
  };

  // Installs（手動入力 from settings）
  const installs: MetricsSnapshot["installs"] = {
    total: settings.installs?.total || 0,
    sources: settings.installs?.sources || [],
  };

  return {
    collectedAt: new Date().toISOString(),
    github,
    twitter,
    revenue,
    installs,
  };
}
