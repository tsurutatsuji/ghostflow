import type { HistoryEntry, TokenUsage } from "@/types/workflow";

export interface Stats {
  totalRuns: number;
  successCount: number;
  errorCount: number;
  successRate: number;
  avgDuration: number;
  /** トークン消費の合計 */
  totalTokenUsage: TokenUsage;
  /** 1実行あたりの平均トークン消費 */
  avgTokensPerRun: number;
  recentRuns: HistoryEntry[];
}

export function calcStats(history: HistoryEntry[]): Stats {
  const totalRuns = history.length;
  const successCount = history.filter((h) => h.status === "success").length;
  const errorCount = history.filter((h) => h.status === "error").length;
  const successRate = totalRuns > 0 ? Math.round((successCount / totalRuns) * 100) : 0;

  const durations = history.filter((h) => h.duration).map((h) => h.duration!);
  const avgDuration =
    durations.length > 0
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : 0;

  // トークン統計
  const totalTokenUsage: TokenUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  for (const h of history) {
    if (h.totalTokenUsage) {
      totalTokenUsage.inputTokens += h.totalTokenUsage.inputTokens;
      totalTokenUsage.outputTokens += h.totalTokenUsage.outputTokens;
      totalTokenUsage.totalTokens += h.totalTokenUsage.totalTokens;
    }
  }

  const runsWithTokens = history.filter((h) => h.totalTokenUsage && h.totalTokenUsage.totalTokens > 0);
  const avgTokensPerRun =
    runsWithTokens.length > 0
      ? Math.round(totalTokenUsage.totalTokens / runsWithTokens.length)
      : 0;

  return {
    totalRuns,
    successCount,
    errorCount,
    successRate,
    avgDuration,
    totalTokenUsage,
    avgTokensPerRun,
    recentRuns: history.slice(0, 10),
  };
}
