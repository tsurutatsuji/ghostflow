import { NextResponse } from "next/server";

interface HealthResult {
  name: string;
  status: "ok" | "ng" | "skip";
  message: string;
  testedAt: string;
}

/** GET /api/apps/health — 全外部サービスのヘルスチェック */
export async function GET() {
  const results: HealthResult[] = [];
  const now = new Date().toISOString();

  // 1. Hacker News API
  try {
    const res = await fetch("https://hacker-news.firebaseio.com/v0/topstories.json");
    const ids = await res.json();
    results.push({
      name: "Hacker News API（公式）",
      status: Array.isArray(ids) && ids.length > 0 ? "ok" : "ng",
      message: Array.isArray(ids) ? `${ids.length}件の記事IDを取得` : "データ取得失敗",
      testedAt: now,
    });
  } catch (e) {
    results.push({ name: "Hacker News API（公式）", status: "ng", message: String(e), testedAt: now });
  }

  // 2. GitHub API
  try {
    const res = await fetch(
      "https://api.github.com/search/repositories?q=created:>2026-03-09&sort=stars&per_page=1",
      { headers: { Accept: "application/vnd.github.v3+json" } }
    );
    const data = await res.json();
    results.push({
      name: "GitHub API (Trending代替)",
      status: data.items?.length > 0 ? "ok" : "ng",
      message: data.items?.length > 0 ? `トップ: ${data.items[0].full_name} ★${data.items[0].stargazers_count}` : "データ取得失敗",
      testedAt: now,
    });
  } catch (e) {
    results.push({ name: "GitHub API (Trending代替)", status: "ng", message: String(e), testedAt: now });
  }

  // 3. google-trends-api
  try {
    const gt = await import("google-trends-api");
    const raw = await gt.default.interestOverTime({
      keyword: "AI",
      startTime: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      geo: "JP",
    });
    if (raw.startsWith("<")) {
      results.push({ name: "google-trends-api", status: "ng", message: "Googleにアクセス制限されている（時間をおいて再試行）", testedAt: now });
    } else {
      const data = JSON.parse(raw);
      const count = data.default.timelineData.length;
      results.push({ name: "google-trends-api", status: "ok", message: `${count}データポイント取得`, testedAt: now });
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    results.push({
      name: "google-trends-api",
      status: msg.includes("Unexpected token") ? "ng" : "ng",
      message: msg.includes("Unexpected token") ? "Googleにアクセス制限されている（時間をおいて再試行）" : msg.slice(0, 100),
      testedAt: now,
    });
  }

  // 4. node-cron
  try {
    const cron = await import("node-cron");
    const valid = cron.default.validate("*/30 * * * *");
    results.push({ name: "node-cron", status: valid ? "ok" : "ng", message: valid ? "cron式の検証が正常動作" : "検証失敗", testedAt: now });
  } catch (e) {
    results.push({ name: "node-cron", status: "ng", message: String(e), testedAt: now });
  }

  // 5. puppeteer-core
  try {
    const puppeteer = await import("puppeteer-core");
    const browser = await puppeteer.default.launch({
      executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
      headless: true,
      args: ["--no-sandbox"],
    });
    const page = await browser.newPage();
    await page.goto("https://example.com", { waitUntil: "domcontentloaded", timeout: 10000 });
    const title = await page.title();
    await browser.close();
    results.push({ name: "puppeteer-core", status: "ok", message: `ページ取得成功: ${title}`, testedAt: now });
  } catch (e) {
    results.push({ name: "puppeteer-core", status: "ng", message: (e instanceof Error ? e.message : String(e)).slice(0, 100), testedAt: now });
  }

  // 6-10. Webサービス・参考実装はスキップ
  for (const name of ["pytrends", "Grok (X内蔵AI)", "daily.dev", "ossinsight", "fintwit-bot", "DevPulse", "framer-motion", "react-three-fiber", "socialdata-api"]) {
    results.push({ name, status: "skip", message: "Webサービス・UI用・参考実装のためヘルスチェック対象外", testedAt: now });
  }

  return NextResponse.json({ results, checkedAt: now });
}
