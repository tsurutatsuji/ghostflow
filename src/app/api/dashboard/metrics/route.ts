import { NextRequest, NextResponse } from "next/server";
import {
  collectAllMetrics,
  loadCachedMetrics,
  saveCachedMetrics,
  calcDelta,
  formatDeltaNotification,
} from "@/lib/metrics-collector";
import { notifyDiscord } from "@/lib/notifier";

/**
 * GET /api/dashboard/metrics
 * キャッシュからメトリクスを返す。
 * ?refresh=true で外部APIから再取得。
 */
export async function GET(req: NextRequest) {
  const refresh = req.nextUrl.searchParams.get("refresh") === "true";

  if (refresh) {
    const prev = loadCachedMetrics();
    const current = await collectAllMetrics();
    saveCachedMetrics(current);

    const deltas = calcDelta(prev, current);
    if (deltas.length > 0) {
      const message = formatDeltaNotification(deltas);
      await notifyDiscord(message);
    }

    return NextResponse.json({ metrics: current, deltas });
  }

  // キャッシュがあればそれを返す、なければ空のスナップショット
  const cached = loadCachedMetrics();
  if (cached) {
    return NextResponse.json({ metrics: cached, deltas: [] });
  }

  // キャッシュなし → 初回取得
  const current = await collectAllMetrics();
  saveCachedMetrics(current);
  return NextResponse.json({ metrics: current, deltas: [] });
}

/**
 * POST /api/dashboard/metrics
 * 強制リフレッシュ + 差分検知 + 変化通知
 */
export async function POST() {
  const prev = loadCachedMetrics();
  const current = await collectAllMetrics();
  saveCachedMetrics(current);

  const deltas = calcDelta(prev, current);
  if (deltas.length > 0) {
    const message = formatDeltaNotification(deltas);
    await notifyDiscord(message);
  }

  return NextResponse.json({ metrics: current, deltas });
}
