/**
 * GhostFlow スケジューラ
 *
 * cron付きワークフローを定期実行する独立プロセス。
 * 設計方針: run → evaluate → sleep → repeat
 * - LLMは各ノードの実行時のみ使用
 * - スケジューリング・cron判定・ファイルI/Oはすべてコード側
 */

import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import type { Workflow, HistoryEntry } from "../types/workflow";
import { executeDag, type NodeResult } from "../lib/dag-executor";

const WF_PATH = join(process.cwd(), "data", "workflows.json");
const HISTORY_PATH = join(process.cwd(), "data", "history.json");
const MAX_CONCURRENT_WF = 1; // WFの同時実行数制限（Claude CLIレート制限対策）

function readWorkflows(): Workflow[] {
  return JSON.parse(readFileSync(WF_PATH, "utf-8"));
}

function readHistory(): HistoryEntry[] {
  return JSON.parse(readFileSync(HISTORY_PATH, "utf-8"));
}

function writeHistory(history: HistoryEntry[]) {
  writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2), "utf-8");
}

function writeWorkflows(workflows: Workflow[]) {
  writeFileSync(WF_PATH, JSON.stringify(workflows, null, 2), "utf-8");
}

/** 簡易cron判定: 現在の分・時・日・月・曜日がcron式にマッチするか */
function cronMatches(cronExpr: string, now: Date): boolean {
  const parts = cronExpr.trim().split(/\s+/);
  if (parts.length !== 5) return false;

  const [minExpr, hourExpr, dayExpr, monthExpr, dowExpr] = parts;
  const minute = now.getMinutes();
  const hour = now.getHours();
  const day = now.getDate();
  const month = now.getMonth() + 1;
  const dow = now.getDay(); // 0=Sun

  return (
    fieldMatches(minExpr, minute) &&
    fieldMatches(hourExpr, hour) &&
    fieldMatches(dayExpr, day) &&
    fieldMatches(monthExpr, month) &&
    fieldMatches(dowExpr, dow)
  );
}

function fieldMatches(expr: string, value: number): boolean {
  if (expr === "*") return true;

  // */N (every N)
  const stepMatch = expr.match(/^\*\/(\d+)$/);
  if (stepMatch) return value % parseInt(stepMatch[1]) === 0;

  // Range: 1-5
  const rangeMatch = expr.match(/^(\d+)-(\d+)$/);
  if (rangeMatch) {
    const start = parseInt(rangeMatch[1]);
    const end = parseInt(rangeMatch[2]);
    return value >= start && value <= end;
  }

  // Comma-separated: 1,3,5
  const parts = expr.split(",");
  return parts.some((p) => parseInt(p.trim()) === value);
}

let runningCount = 0;

async function runScheduledWorkflow(wf: Workflow) {
  if (runningCount >= MAX_CONCURRENT_WF) {
    console.log(`[scheduler] Skipping ${wf.name} — max concurrent limit`);
    return;
  }

  runningCount++;
  console.log(`[scheduler] Running: ${wf.name}`);

  const historyEntry: HistoryEntry = {
    id: `run-${Date.now()}`,
    workflowId: wf.id,
    startedAt: new Date().toISOString(),
    status: "running",
    nodeResults: [],
  };

  try {
    const nodeResults: NodeResult[] = await executeDag(
      wf,
      (type, nodeId, data) => {
        console.log(`  [${type}] ${nodeId}`, data?.result?.slice(0, 80) || data?.error || "");
      },
      2
    );

    historyEntry.nodeResults = nodeResults.map((r) => ({
      nodeId: r.nodeId,
      status: (r.status === "skipped" ? "error" : r.status) as "done" | "error",
      result: r.result,
      duration: r.duration,
      tokenUsage: r.tokenUsage,
    }));
    historyEntry.status = nodeResults.some((r) => r.status === "error" || r.status === "skipped")
      ? "error"
      : "success";
  } catch (err) {
    historyEntry.status = "error";
    console.error(`[scheduler] Error in ${wf.name}:`, err);
  }

  historyEntry.finishedAt = new Date().toISOString();
  historyEntry.duration = historyEntry.nodeResults.reduce(
    (sum, r) => sum + r.duration,
    0
  );

  // 履歴保存
  const history = readHistory();
  history.unshift(historyEntry);
  if (history.length > 50) history.length = 50;
  writeHistory(history);

  // WFの最終実行情報を更新
  const wfs = readWorkflows();
  const target = wfs.find((w) => w.id === wf.id);
  if (target) {
    target.lastRunAt = historyEntry.finishedAt;
    target.lastStatus = historyEntry.status as "success" | "error";
    writeWorkflows(wfs);
  }

  runningCount--;
  console.log(`[scheduler] Done: ${wf.name} — ${historyEntry.status}`);
}

/** メインループ: 1分おきにcron付きWFをチェック */
function startScheduler() {
  console.log("[scheduler] GhostFlow Scheduler started");
  console.log("[scheduler] Checking every 60s for cron workflows...");

  // 起動時に一度チェック
  tick();

  // 1分おきにチェック
  setInterval(tick, 60 * 1000);
}

function tick() {
  const now = new Date();
  const workflows = readWorkflows();
  const cronWorkflows = workflows.filter((wf) => wf.cron && wf.enabled);

  for (const wf of cronWorkflows) {
    if (cronMatches(wf.cron!, now)) {
      runScheduledWorkflow(wf);
    }
  }
}

startScheduler();
