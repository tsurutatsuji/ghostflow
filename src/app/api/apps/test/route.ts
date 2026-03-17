import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/apps/test — アプリ/ツールのテスト実行
 * body: { appName: string, input: string }
 * 各アプリに仮の入力を渡して、実際の出力を返す
 */
export async function POST(req: NextRequest) {
  const { appName, input } = await req.json();

  if (!appName) {
    return NextResponse.json({ error: "appName is required" }, { status: 400 });
  }

  try {
    const result = await runAppTest(appName, input || "");
    return NextResponse.json({ ok: true, output: result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ ok: false, output: `エラー: ${msg}` });
  }
}

async function runAppTest(appName: string, input: string): Promise<string> {
  switch (appName) {
    case "google-trends-api": {
      const googleTrends = await import("google-trends-api");
      // 自然言語の質問ではなく、短いキーワードに変換
      const keyword = (input || "AI").replace(/[？?。、!！]/g, "").trim().split(/\s+/)[0].slice(0, 30);
      try {
        const raw = await googleTrends.default.interestOverTime({
          keyword,
          startTime: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          geo: "JP",
        });
        // Google がHTMLを返した場合のチェック
        if (raw.startsWith("<") || raw.startsWith("<!")) {
          return `Google側の一時的なアクセス制限により、データを取得できませんでした。\n\n対処法:\n・しばらく時間をおいてから再試行してください（数分〜数十分）\n・短い単語（例: AI、React、Python）で試してください\n\n※ これはGoogleのbot対策によるもので、ツール自体の不具合ではありません`;
        }
        const data = JSON.parse(raw);
        const points = data.default.timelineData.slice(-5);
        if (!points || points.length === 0) {
          return `「${keyword}」の検索データが見つかりませんでした。\n別のキーワードで試してください（例: AI、React、Python）`;
        }
        const lines = points.map(
          (p: { formattedAxisTime: string; value: number[] }) =>
            `${p.formattedAxisTime} → 関心度: ${p.value[0]}`
        );
        return `「${keyword}」の検索トレンド（日本・直近7日）:\n\n${lines.join("\n")}\n\n※ 関心度は0〜100で表示。100が期間内の最高値`;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.includes("Unexpected token")) {
          return `Google側の一時的なアクセス制限により、データを取得できませんでした。\n\n対処法:\n・しばらく時間をおいてから再試行してください\n・短い単語（例: AI、React、Python）で試してください`;
        }
        return `エラー: ${msg.slice(0, 200)}`;
      }
    }

    case "Hacker News API（公式）": {
      const limit = parseInt(input) || 5;
      const idsRes = await fetch("https://hacker-news.firebaseio.com/v0/topstories.json");
      const ids = (await idsRes.json()) as number[];
      const stories = await Promise.all(
        ids.slice(0, limit).map(async (id: number) => {
          const r = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`);
          return r.json() as Promise<{ title: string; score: number; descendants: number }>;
        })
      );
      const lines = stories.map(
        (s, i) => `${i + 1}. ${s.title}\n   スコア: ${s.score} / コメント: ${s.descendants}`
      );
      return `Hacker News トップ${limit}記事:\n\n${lines.join("\n\n")}`;
    }

    case "GitHub API (Trending代替)": {
      const language = input || "";
      const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const q = language
        ? `created:>${oneWeekAgo}+language:${language}`
        : `created:>${oneWeekAgo}`;
      const res = await fetch(
        `https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=5`,
        { headers: { Accept: "application/vnd.github.v3+json" } }
      );
      const data = (await res.json()) as {
        items: { full_name: string; description: string; stargazers_count: number; language: string }[];
      };
      const lines = data.items.map(
        (r, i) => `${i + 1}. ${r.full_name} ★${r.stargazers_count}\n   ${r.description?.slice(0, 80) || "（説明なし）"}\n   言語: ${r.language || "不明"}`
      );
      return `今週のGitHubトレンド${language ? `（${language}）` : ""}:\n\n${lines.join("\n\n")}`;
    }

    case "node-cron": {
      const cronExpr = input || "*/30 * * * *";
      const cron = await import("node-cron");
      const valid = cron.default.validate(cronExpr);
      if (!valid) return `「${cronExpr}」は無効なcron式です`;
      const explanations: Record<string, string> = {
        "*/30 * * * *": "30分ごとに実行",
        "0 * * * *": "毎時0分に実行",
        "0 */2 * * *": "2時間ごとに実行",
        "0 20 * * 1-5": "平日20時に実行",
        "0 13 * * 0,6": "土日13時に実行",
      };
      return `cron式「${cronExpr}」は有効です ✓\n意味: ${explanations[cronExpr] || "カスタムスケジュール"}`;
    }

    case "puppeteer-core": {
      const url = input || "https://news.ycombinator.com/";
      const puppeteer = await import("puppeteer-core");
      const browser = await puppeteer.default.launch({
        executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
        headless: true,
        args: ["--no-sandbox"],
      });
      const page = await browser.newPage();
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 10000 });
      const title = await page.title();
      const bodyText = await page.evaluate(() => document.body?.innerText?.slice(0, 300) || "");
      await browser.close();
      return `ページ取得成功 ✓\nURL: ${url}\nタイトル: ${title}\n\n本文プレビュー:\n${bodyText}`;
    }

    case "pytrends": {
      const keyword = input || "vibe coding";
      const { execSync } = await import("child_process");
      const script = `
from pytrends.request import TrendReq
import json
pytrends = TrendReq(hl='ja-JP', tz=540)
pytrends.build_payload(['${keyword.replace(/'/g, "")}'], timeframe='now 7-d', geo='JP')
data = pytrends.interest_over_time()
if not data.empty:
    result = []
    for idx, row in data.tail(5).iterrows():
        result.append({"time": idx.strftime("%m/%d %H:%M"), "value": int(row.iloc[0])})
    print(json.dumps(result))
else:
    print("[]")
`;
      const out = execSync(`D:/oss-tools/pytools/Scripts/python -c "${script.replace(/\n/g, ";").replace(/"/g, '\\"')}"`, {
        encoding: "utf-8",
        timeout: 30000,
      }).trim();
      const points = JSON.parse(out || "[]") as { time: string; value: number }[];
      if (points.length === 0) return `「${keyword}」のデータが見つかりませんでした`;
      const lines = points.map((p) => `${p.time} → 関心度: ${p.value}`);
      return `「${keyword}」の検索トレンド（日本・直近7日・高精度版）:\n${lines.join("\n")}`;
    }

    case "ossinsight": {
      const query = input || "trending repositories";
      return `OSSInsightはWebサービスです。\nブラウザで https://ossinsight.io/ にアクセスして「${query}」を検索してください。\nAPIでの直接取得は今後対応予定です。`;
    }

    case "Grok (X内蔵AI)": {
      return `GrokはX（Twitter）内蔵のAIサービスです。\nブラウザで https://x.com/i/grok にアクセスして質問してください。\n例: 「今Xで一番バズっているアプリは何？」`;
    }

    case "daily.dev": {
      return `daily.devは開発者向けニュース集約サービスです。\nブラウザで https://app.daily.dev/ にアクセスすると、今話題のテック記事が集約されています。\nAPI接続は今後対応予定です。`;
    }

    case "framer-motion":
      return `framer-motionはアニメーションライブラリです。\n画面上のパーツ（ボタン・カード等）に動きをつけるために使います。\nダッシュボードのリアルタイム可視化で使用予定です。\n\n※テスト実行は画面上のアニメーションで確認するため、ここでは省略`;

    case "react-three-fiber":
      return `react-three-fiberは3D表示ライブラリです。\nダッシュボードでツール/エージェントが動いている様子を3D空間で表示するために使います。\n\n※テスト実行は3D画面の構築が必要なため、ここでは省略`;

    case "fintwit-bot":
      return `fintwit-botは金融系SNS分析の参考実装です。\n場所: D:/oss-tools/repos/fintwit-bot\nX/Redditからリアルタイムで話題を追跡する仕組みを参考にしています。`;

    case "DevPulse":
      return `DevPulseは複数ニュースソースのAI要約の参考実装です。\n場所: D:/oss-tools/repos/DevPulse\nHN + GitHub + Dev.to + X + YouTubeを集約する設計パターンを参考にしています。`;

    case "socialdata-api":
      return `有料サービスのためテスト不可。\n無料の代替手段（X公式API + Hacker News API + GitHub API）で同等の情報収集を行っています。`;

    default:
      return `「${appName}」のテストは未実装です`;
  }
}
