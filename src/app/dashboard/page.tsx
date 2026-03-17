"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useLangStore } from "@/store/lang-store";
import { useDashboard3DStore, type ViewMode3D } from "@/store/dashboard3d-store";
import { t } from "@/lib/i18n";
import { calcStats, type Stats } from "@/lib/stats";
import type { HistoryEntry, Workflow } from "@/types/workflow";
import type { MetricsSnapshot, MetricsDelta } from "@/lib/metrics-collector";

const Dashboard3DView = dynamic(
  () => import("@/components/dashboard3d/Dashboard3DView"),
  { ssr: false, loading: () => (
    <div className="w-full flex items-center justify-center text-text-dim text-[0.8rem]" style={{ height: "60vh", background: "#07090f" }}>
      3D Loading<span className="animate-blink">_</span>
    </div>
  )}
);

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${min}m ${rem}s`;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("ja-JP", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function DeltaBadge({ prev, current }: { prev?: number; current: number }) {
  if (prev === undefined || prev === current) return null;
  const diff = current - prev;
  const isUp = diff > 0;
  return (
    <span className={`text-[0.65rem] ml-1.5 font-mono ${isUp ? "text-success" : "text-error"}`}>
      {isUp ? "+" : ""}{diff} {isUp ? "↑" : "↓"}
    </span>
  );
}

function MetricCard({
  label, value, prevValue, prefix, suffix, icon,
}: {
  label: string; value: number; prevValue?: number;
  prefix?: string; suffix?: string; icon?: string;
}) {
  return (
    <div className="relative bg-surface border border-border rounded-xl p-5 hover:border-cyber hover:-translate-y-0.5 hover:shadow-[0_4px_20px_rgba(106,158,255,0.1)] transition-all duration-200 group">
      <div className="text-text-dim text-[0.7rem] mb-2 uppercase tracking-wider">{label}</div>
      <div className="text-cyber text-[1.8rem] font-bold leading-tight">
        {icon && <span className="mr-1">{icon}</span>}
        {prefix}
        {value.toLocaleString()}
        {suffix}
        <DeltaBadge prev={prevValue} current={value} />
      </div>
      <div className="absolute top-3 right-3 w-2 h-2 rounded-full bg-cyber/30 group-hover:bg-cyber animate-pulse-glow" />
    </div>
  );
}

function WfPipelineCard({ workflow, lastRun }: { workflow: Workflow; lastRun?: { status: string; startedAt: string; duration?: number } }) {
  const router = useRouter();
  const nodeCount = workflow.nodes?.length || 0;
  const isActive = lastRun?.status === "running";
  const isSuccess = lastRun?.status === "success";
  const isError = lastRun?.status === "error";

  return (
    <div
      onClick={() => router.push(`/workflow/${workflow.id}`)}
      className={`
        relative bg-surface border rounded-xl p-4 cursor-pointer transition-all duration-200
        hover:-translate-y-0.5 hover:shadow-[0_4px_20px_rgba(106,158,255,0.1)]
        ${isActive ? "border-running shadow-[0_0_12px_rgba(245,158,66,0.15)]" : ""}
        ${isSuccess ? "border-success/40" : ""}
        ${isError ? "border-error/40" : ""}
        ${!lastRun ? "border-border" : ""}
      `}
    >
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-text text-[0.85rem] font-medium truncate flex-1">{workflow.name}</h3>
        <div className={`
          w-2.5 h-2.5 rounded-full ml-2 flex-shrink-0
          ${isActive ? "bg-running animate-pulse" : ""}
          ${isSuccess ? "bg-success" : ""}
          ${isError ? "bg-error" : ""}
          ${!lastRun ? "bg-border-bright" : ""}
        `} />
      </div>

      {/* ミニパイプライン可視化 */}
      {nodeCount > 0 && (
        <div className="flex items-center gap-1 mb-3">
          {Array.from({ length: Math.min(nodeCount, 6) }).map((_, i) => (
            <div key={i} className="flex items-center">
              <div className={`
                w-6 h-6 rounded-md flex items-center justify-center text-[0.55rem] font-mono
                ${i === 0 && isActive ? "bg-running/20 text-running border border-running/40" : ""}
                ${isSuccess ? "bg-success/10 text-success border border-success/30" : ""}
                ${isError && i === nodeCount - 1 ? "bg-error/10 text-error border border-error/30" : ""}
                ${!isActive && !isSuccess && !isError ? "bg-surface-hover text-text-dim border border-border" : ""}
                ${isSuccess || (isActive && i < 1) ? "bg-success/10 text-success border border-success/30" : ""}
              `}>
                {i + 1}
              </div>
              {i < Math.min(nodeCount, 6) - 1 && (
                <div className={`w-3 h-px mx-0.5 ${isSuccess ? "bg-success/40" : "bg-border-bright"}`} />
              )}
            </div>
          ))}
          {nodeCount > 6 && <span className="text-text-dim text-[0.6rem] ml-1">+{nodeCount - 6}</span>}
        </div>
      )}

      <div className="flex items-center justify-between text-[0.65rem] text-text-dim">
        <span>{nodeCount} nodes</span>
        {lastRun && (
          <span>{lastRun.duration ? formatDuration(lastRun.duration) : ""} · {formatDate(lastRun.startedAt)}</span>
        )}
      </div>
    </div>
  );
}

const VIEW_MODE_LABELS: Record<ViewMode3D, string> = {
  "3d": "3D全画面",
  hybrid: "ハイブリッド",
  "2d": "2Dのみ",
};

export default function DashboardPage() {
  const router = useRouter();
  const { lang } = useLangStore();
  const viewMode = useDashboard3DStore((s) => s.viewMode);
  const setViewMode = useDashboard3DStore((s) => s.setViewMode);
  const [stats, setStats] = useState<Stats | null>(null);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string; currentPhase?: string }>>([]);
  const [skills, setSkills] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<MetricsSnapshot | null>(null);
  const [prevMetrics, setPrevMetrics] = useState<MetricsSnapshot | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/dashboard/stats").then((r) => r.json()),
      fetch("/api/workflows").then((r) => r.json()),
      fetch("/api/projects").then((r) => r.json()).catch(() => []),
      fetch("/api/skills").then((r) => r.json()).catch(() => []),
    ]).then(([historyData, wfData, projData, skillData]) => {
      setStats(calcStats(historyData as HistoryEntry[]));
      setWorkflows(wfData as Workflow[]);
      setProjects(projData as Array<{ id: string; name: string; currentPhase?: string }>);
      setSkills(Array.isArray(skillData) ? skillData.map((s: { id?: string; name?: string; title?: string }) => ({ id: s.id || "", name: s.name || s.title || "" })) : []);
      setLoading(false);
    });

    fetch("/api/dashboard/metrics")
      .then((r) => r.json())
      .then((data: { metrics: MetricsSnapshot; deltas: MetricsDelta[] }) => {
        setMetrics(data.metrics);
        setMetricsLoading(false);
      })
      .catch(() => setMetricsLoading(false));
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/dashboard/metrics?refresh=true");
      const data = await res.json();
      if (metrics) setPrevMetrics(metrics);
      setMetrics(data.metrics);
    } catch { /* ignore */ }
    setRefreshing(false);
  }, [metrics]);

  const getWfName = (id: string) =>
    workflows.find((w) => w.id === id)?.name || id;

  const getLastRun = (wfId: string) => {
    if (!stats) return undefined;
    return stats.recentRuns.find((r) => r.workflowId === wfId);
  };

  const prevGithubStars = prevMetrics?.github.totalStars;
  const prevXLikes = prevMetrics?.twitter.totalLikes;
  const prevXReplies = prevMetrics?.twitter.totalReplies;
  const prevRevenue = prevMetrics?.revenue.total;
  const prevInstalls = prevMetrics?.installs.total;

  return (
    <div className="min-h-screen px-6 py-8 max-w-6xl mx-auto">
      {/* ヘッダー */}
      <div className="flex items-center justify-between mb-10">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.push("/")}
            className="text-text-dim hover:text-text transition-colors text-[0.8rem]"
          >
            ← {t("back", lang)}
          </button>
          <div className="h-4 w-px bg-border" />
          <h1 className="text-[1.4rem] font-bold bg-gradient-to-r from-cyber to-accent2 bg-clip-text text-transparent">
            GhostFlow
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {metrics?.collectedAt && (
            <span className="text-text-dim text-[0.65rem] font-mono">
              {formatDate(metrics.collectedAt)}
            </span>
          )}
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="text-[0.7rem] font-mono border border-border rounded-lg px-3 py-1.5 hover:border-cyber hover:text-cyber transition-all disabled:opacity-50"
          >
            {refreshing ? "↻ ..." : "↻ Refresh"}
          </button>
        </div>
      </div>

      {/* ━━━ 3Dビジュアライゼーション ━━━ */}
      {viewMode !== "2d" && (
        <div className="mb-6 rounded-xl overflow-hidden border border-border">
          <Dashboard3DView
            workflows={workflows}
            projects={projects}
            recentRuns={stats?.recentRuns.map((r) => ({ workflowId: r.workflowId, status: r.status })) ?? []}
            skills={skills}
          />
        </div>
      )}

      {/* ━━━ ビューモード トグル ━━━ */}
      <div className="flex items-center gap-1 mb-8">
        {(["3d", "hybrid", "2d"] as ViewMode3D[]).map((mode) => (
          <button
            key={mode}
            onClick={() => setViewMode(mode)}
            className={`
              px-3 py-1.5 text-[0.7rem] font-mono rounded-lg border transition-all
              ${viewMode === mode
                ? "border-cyber bg-cyber/10 text-cyber"
                : "border-border text-text-dim hover:border-cyber/50 hover:text-text"
              }
            `}
          >
            {VIEW_MODE_LABELS[mode]}
          </button>
        ))}
      </div>

      {/* ━━━ メトリクスカード ━━━ （3D全画面時は非表示） */}
      {viewMode === "3d" ? null : metricsLoading ? (
        <div className="text-text-dim text-[0.85rem] mb-10">
          {t("loading", lang)}<span className="animate-blink">_</span>
        </div>
      ) : metrics ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-10">
          <MetricCard label="GitHub Stars" value={metrics.github.totalStars} prevValue={prevGithubStars} suffix=" ★" icon="⭐" />
          <MetricCard label="X Likes" value={metrics.twitter.totalLikes} prevValue={prevXLikes} icon="♥" />
          <MetricCard label="X Replies" value={metrics.twitter.totalReplies} prevValue={prevXReplies} icon="💬" />
          <MetricCard label="Revenue" value={metrics.revenue.total} prevValue={prevRevenue} prefix={metrics.revenue.currency === "JPY" ? "¥" : "$"} />
          <MetricCard label="Installs" value={metrics.installs.total} prevValue={prevInstalls} icon="📦" />
        </div>
      ) : null}

      {/* ━━━ WF統計サマリー ━━━ */}
      {viewMode !== "3d" && !loading && stats && (
        <div className="grid grid-cols-3 gap-3 mb-10">
          <div className="bg-surface border border-border rounded-xl p-5">
            <div className="text-text-dim text-[0.7rem] uppercase tracking-wider mb-2">{t("total_runs", lang)}</div>
            <div className="text-[2rem] font-bold text-text">{stats.totalRuns}</div>
          </div>
          <div className="bg-surface border border-border rounded-xl p-5">
            <div className="text-text-dim text-[0.7rem] uppercase tracking-wider mb-2">{t("success_rate", lang)}</div>
            <div className="text-[2rem] font-bold text-success">{stats.successRate}%</div>
          </div>
          <div className="bg-surface border border-border rounded-xl p-5">
            <div className="text-text-dim text-[0.7rem] uppercase tracking-wider mb-2">{t("avg_duration", lang)}</div>
            <div className="text-[2rem] font-bold text-accent2">{formatDuration(stats.avgDuration)}</div>
          </div>
        </div>
      )}

      {/* ━━━ 成功/失敗バー ━━━ */}
      {viewMode !== "3d" && stats && stats.totalRuns > 0 && (
        <div className="mb-10">
          <h2 className="text-text-dim text-[0.75rem] uppercase tracking-wider mb-3">
            {lang === "ja" ? "実行結果" : "Execution Results"}
          </h2>
          <div className="flex gap-1 h-3 rounded-full overflow-hidden bg-surface">
            {stats.successCount > 0 && (
              <div
                className="bg-success rounded-full transition-all duration-500"
                style={{ width: `${(stats.successCount / stats.totalRuns) * 100}%` }}
              />
            )}
            {stats.errorCount > 0 && (
              <div
                className="bg-error rounded-full transition-all duration-500"
                style={{ width: `${(stats.errorCount / stats.totalRuns) * 100}%` }}
              />
            )}
          </div>
          <div className="flex justify-between mt-2 text-[0.65rem] font-mono text-text-dim">
            <span className="text-success">✓ {stats.successCount}</span>
            <span className="text-error">✗ {stats.errorCount}</span>
          </div>
        </div>
      )}

      {/* ━━━ ワークフロー一覧（パイプラインカード） ━━━ */}
      {viewMode !== "3d" && !loading && workflows.length > 0 && (
        <div className="mb-10">
          <h2 className="text-text-dim text-[0.75rem] uppercase tracking-wider mb-4">
            Workflows ({workflows.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {workflows.map((wf) => (
              <WfPipelineCard
                key={wf.id}
                workflow={wf}
                lastRun={getLastRun(wf.id)}
              />
            ))}
          </div>
        </div>
      )}

      {/* ━━━ 最近の実行 ━━━ */}
      {viewMode !== "3d" && stats && stats.recentRuns.length > 0 && (
        <div className="mb-10">
          <h2 className="text-text-dim text-[0.75rem] uppercase tracking-wider mb-4">
            {lang === "ja" ? "最近の実行" : "Recent Runs"}
          </h2>
          <div className="bg-surface border border-border rounded-xl overflow-hidden">
            {stats.recentRuns.map((run, i) => (
              <div
                key={run.id}
                className={`flex items-center gap-4 px-5 py-3.5 text-[0.8rem] hover:bg-surface-hover transition-colors cursor-pointer ${
                  i < stats.recentRuns.length - 1 ? "border-b border-border" : ""
                }`}
                onClick={() => router.push(`/workflow/${run.workflowId}`)}
              >
                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                  run.status === "success" ? "bg-success" : "bg-error"
                }`} />
                <span className="text-cyber flex-1 truncate font-medium">
                  {getWfName(run.workflowId)}
                </span>
                <span className="text-text-dim font-mono text-[0.7rem]">
                  {run.duration ? formatDuration(run.duration) : "--"}
                </span>
                <span className="text-text-dim font-mono text-[0.7rem]">
                  {formatDate(run.startedAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ━━━ GitHub リポジトリ & X投稿 ━━━ */}
      {viewMode !== "3d" && metrics && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
          {metrics.github.repos.length > 0 && (
            <div>
              <h2 className="text-text-dim text-[0.75rem] uppercase tracking-wider mb-3">GitHub</h2>
              <div className="flex flex-wrap gap-2">
                {metrics.github.repos.slice(0, 10).map((repo) => (
                  <a
                    key={repo.name}
                    href={repo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-surface border border-border rounded-lg px-3 py-1.5 text-[0.7rem] hover:border-cyber hover:-translate-y-0.5 transition-all"
                  >
                    <span className="text-text">{repo.name}</span>
                    <span className="text-cyber ml-2">★{repo.stars}</span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {metrics.twitter.recentPosts.length > 0 && (
            <div>
              <h2 className="text-text-dim text-[0.75rem] uppercase tracking-wider mb-3">X Posts</h2>
              <div className="space-y-1.5">
                {metrics.twitter.recentPosts.slice(0, 5).map((post) => (
                  <div key={post.id} className="flex items-center gap-3 bg-surface border border-border rounded-lg px-3 py-2 text-[0.7rem]">
                    <span className="text-text flex-1 truncate">{post.text}</span>
                    <span className="text-error whitespace-nowrap">♥{post.likes}</span>
                    <span className="text-text-dim whitespace-nowrap font-mono">{formatDate(post.postedAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {loading && (
        <div className="text-text-dim text-center py-20">
          {t("loading", lang)}<span className="animate-blink">_</span>
        </div>
      )}
    </div>
  );
}
