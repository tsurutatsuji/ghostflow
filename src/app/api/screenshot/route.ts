import { NextRequest, NextResponse } from "next/server";
import { chromium } from "playwright";
import fs from "fs";
import path from "path";

export const runtime = "nodejs";

/** POST — HTML → PNG スクリーンショット */
export async function POST(req: NextRequest) {
  const { htmlPath, outputPath, width = 390, height = 844 } = await req.json();

  if (!htmlPath) {
    return NextResponse.json({ error: "htmlPath required" }, { status: 400 });
  }

  const normalizedHtmlPath = path.resolve(htmlPath);
  if (!fs.existsSync(normalizedHtmlPath)) {
    return NextResponse.json(
      { error: `ファイルが見つかりません: ${normalizedHtmlPath}` },
      { status: 404 }
    );
  }

  // 出力先: 指定がなければHTMLと同じディレクトリに screenshot.png
  const normalizedOutputPath = outputPath
    ? path.resolve(outputPath)
    : path.join(path.dirname(normalizedHtmlPath), "screenshot.png");

  // 出力先ディレクトリ作成
  const outDir = path.dirname(normalizedOutputPath);
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 2, // Retina品質
    });
    const page = await context.newPage();

    // file:// で HTML を開く
    const fileUrl = `file:///${normalizedHtmlPath.replace(/\\/g, "/")}`;
    await page.goto(fileUrl, { waitUntil: "networkidle" });
    await page.screenshot({
      path: normalizedOutputPath,
      type: "png",
      fullPage: false,
    });

    return NextResponse.json({ ok: true, path: normalizedOutputPath });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  } finally {
    if (browser) await browser.close();
  }
}
