import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import type { Workflow, HistoryEntry } from "@/types/workflow";
import type { Project } from "@/types/project";
import { executeDag, sumTokenUsage } from "@/lib/dag-executor";
import { notifyWorkflowResult } from "@/lib/notifier";
import { addMemory } from "@/lib/memory-manager";
import { recordSkillResult } from "@/lib/skill-stats";

const WF_PATH = join(process.cwd(), "data", "workflows.json");
const HISTORY_PATH = join(process.cwd(), "data", "history.json");

function readWorkflows(): Workflow[] {
  return JSON.parse(readFileSync(WF_PATH, "utf-8"));
}

function writeWorkflows(workflows: Workflow[]) {
  writeFileSync(WF_PATH, JSON.stringify(workflows, null, 2), "utf-8");
}

function readHistory(): HistoryEntry[] {
  return JSON.parse(readFileSync(HISTORY_PATH, "utf-8"));
}

function writeHistory(history: HistoryEntry[]) {
  writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2), "utf-8");
}

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const workflows = readWorkflows();
  const workflow = workflows.find((w) => w.id === id);

  if (!workflow) {
    return new Response(JSON.stringify({ error: "Workflow not found" }), {
      status: 404,
    });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      function send(data: Record<string, unknown>) {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
        );
      }

      // 実行開始時に lastStatus を "running" に更新
      {
        const wfs = readWorkflows();
        const wf = wfs.find((w) => w.id === id);
        if (wf) {
          wf.lastStatus = "running";
          writeWorkflows(wfs);
        }
      }

      const historyEntry: HistoryEntry = {
        id: `run-${Date.now()}`,
        workflowId: id,
        startedAt: new Date().toISOString(),
        status: "running",
        nodeResults: [],
      };

      // DAG並列実行
      const nodeResults = await executeDag(
        workflow,
        (type, nodeId, data) => {
          if (type === "node-start") {
            send({ type: "node-start", nodeId, label: data?.label });
          } else if (type === "node-done") {
            send({
              type: "node-done",
              nodeId,
              result: data?.result,
              duration: data?.duration,
              tokenUsage: data?.tokenUsage,
            });
          } else if (type === "node-error") {
            send({ type: "node-error", nodeId, error: data?.error });
          } else if (type === "node-skipped") {
            send({ type: "node-skipped", nodeId, label: data?.label });
          } else if (type === "token-warning") {
            send({
              type: "token-warning",
              totalTokenUsage: data?.totalTokenUsage,
            });
          }
        },
        2 // 最大同時実行数
      );

      // トークン合計
      const totalTokenUsage = sumTokenUsage(nodeResults);

      // 完了処理
      historyEntry.nodeResults = nodeResults.map((r) => ({
        nodeId: r.nodeId,
        status: r.status === "skipped" ? "error" : r.status,
        result: r.result,
        duration: r.duration,
        tokenUsage: r.tokenUsage,
      }));
      historyEntry.totalTokenUsage = totalTokenUsage;
      historyEntry.finishedAt = new Date().toISOString();
      historyEntry.status = nodeResults.some((r) => r.status === "error" || r.status === "skipped")
        ? "error"
        : "success";
      historyEntry.duration = nodeResults.reduce(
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
      const wf = wfs.find((w) => w.id === id);
      if (wf) {
        wf.lastRunAt = historyEntry.finishedAt;
        wf.lastStatus = historyEntry.status as "success" | "error";
        writeWorkflows(wfs);
      }

      // スキル統計の記録（ノードごとの成功/失敗で記録）
      try {
        for (const nr of nodeResults) {
          if (nr.skillIds && nr.skillIds.length > 0) {
            const nodeSuccess = nr.status === "done";
            recordSkillResult(nr.skillIds, nodeSuccess);
          }
        }
      } catch {
        // スキル統計記録失敗は無視
      }

      // Discord通知（非同期 — 完了を待たない）
      notifyWorkflowResult(
        workflow.name,
        historyEntry.status as "success" | "error",
        historyEntry.duration
      );

      // メモリ自動記録（LLM不使用 — パターンマッチ）
      try {
        const PROJECTS_PATH = join(process.cwd(), "data", "projects.json");
        const projects: Project[] = JSON.parse(readFileSync(PROJECTS_PATH, "utf-8"));
        // WFに紐づくプロジェクトを探す（全プロジェクトに記録）
        for (const project of projects) {
          // エラーノード → 失敗メモリ
          for (const nr of nodeResults) {
            if (nr.status === "error") {
              const node = workflow.nodes.find((n) => n.id === nr.nodeId);
              addMemory(project.id, {
                type: "failure",
                content: `WF "${workflow.name}" のノード "${node?.label || nr.nodeId}" が失敗: ${nr.result.slice(0, 200)}`,
                source: workflow.id,
              });
            }
          }
          // 全ノード成功 → 成功メモリ
          if (historyEntry.status === "success") {
            addMemory(project.id, {
              type: "success",
              content: `WF "${workflow.name}" が正常完了（${nodeResults.length}ノード、${Math.round((historyEntry.duration || 0) / 1000)}秒）`,
              source: workflow.id,
            });
          }
        }
      } catch {
        // メモリ記録失敗は無視
      }

      send({
        type: "workflow-done",
        status: historyEntry.status,
        totalTokenUsage,
      });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
