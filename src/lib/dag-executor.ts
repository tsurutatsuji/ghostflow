import type { Workflow, WorkflowNode, WorkflowEdge, TokenUsage } from "@/types/workflow";
import { getEdges, getParentIds, getRootIds } from "@/types/workflow";
import { executeNode as runNodeByType } from "./node-executors";

export interface NodeResult {
  nodeId: string;
  status: "done" | "error" | "skipped";
  result: string;
  duration: number;
  tokenUsage?: TokenUsage;
  skillIds?: string[];
}

export type OnNodeEvent = (
  type: "node-start" | "node-done" | "node-error" | "node-skipped" | "token-warning",
  nodeId: string,
  data?: {
    result?: string;
    error?: string;
    duration?: number;
    label?: string;
    tokenUsage?: TokenUsage;
    totalTokenUsage?: TokenUsage;
  }
) => void;

/**
 * DAG（有向非環グラフ）に基づいてノードを並列実行する。
 * - ルートノード（親なし）を最初に実行
 * - 全ての親ノードが完了したノードを次に実行
 * - {{prev}} は直前のノード結果、{{node:ID}} は特定ノードの結果で置換
 * - tokenLimit 超過で残りノードをスキップ
 *
 * トークン効率: LLMは各ノードのプロンプト実行時のみ呼ばれる。
 * DAGトラバーサル・変数置換・依存管理はすべてコード側で処理。
 */
export async function executeDag(
  workflow: Workflow,
  onEvent: OnNodeEvent,
  maxConcurrent: number = 2
): Promise<NodeResult[]> {
  const edges = getEdges(workflow);
  const nodeMap = new Map(workflow.nodes.map((n) => [n.id, n]));
  const results = new Map<string, string>();
  const nodeResults: NodeResult[] = [];
  const completed = new Set<string>();
  const running = new Set<string>();

  // トークンカウンター
  const totalUsage: TokenUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  const tokenLimit = workflow.tokenLimit || 0; // 0 = 無制限
  let tokenLimitExceeded = false;
  let warningFired = false;

  function addUsage(usage?: TokenUsage) {
    if (!usage) return;
    totalUsage.inputTokens += usage.inputTokens;
    totalUsage.outputTokens += usage.outputTokens;
    totalUsage.totalTokens += usage.totalTokens;

    // 80%警告
    if (tokenLimit > 0 && !warningFired && totalUsage.totalTokens >= tokenLimit * 0.8) {
      warningFired = true;
      onEvent("token-warning", "", { totalTokenUsage: { ...totalUsage } });
    }

    // 上限超過
    if (tokenLimit > 0 && totalUsage.totalTokens >= tokenLimit) {
      tokenLimitExceeded = true;
    }
  }

  function resolvePrompt(node: WorkflowNode): string {
    let prompt = node.prompt;

    // {{node:ID}} を特定ノードの結果で置換
    prompt = prompt.replace(/\{\{node:(\w[\w-]*)\}\}/g, (_, id) => {
      return results.get(id) || "";
    });

    // {{prev}} を親ノードの結果で置換（複数親の場合は結合）
    const parentIds = getParentIds(node.id, edges);
    if (parentIds.length > 0) {
      const parentResults = parentIds
        .map((pid) => results.get(pid) || "")
        .filter(Boolean)
        .join("\n\n---\n\n");
      prompt = prompt.replace(/\{\{prev\}\}/g, parentResults);
    }

    return prompt;
  }

  function getReadyNodes(): string[] {
    return workflow.nodes
      .map((n) => n.id)
      .filter((id) => {
        if (completed.has(id) || running.has(id)) return false;
        const parents = getParentIds(id, edges);
        return parents.every((pid) => completed.has(pid));
      });
  }

  async function executeNode(nodeId: string): Promise<void> {
    const node = nodeMap.get(nodeId);
    if (!node) return;

    // トークン上限超過 → スキップ
    if (tokenLimitExceeded) {
      completed.add(nodeId);
      nodeResults.push({
        nodeId,
        status: "skipped",
        result: "Token limit exceeded",
        duration: 0,
      });
      onEvent("node-skipped", nodeId, { label: node.label });
      return;
    }

    running.add(nodeId);
    onEvent("node-start", nodeId, { label: node.label });

    const prompt = resolvePrompt(node);
    const start = Date.now();

    try {
      const execResult = await runNodeByType(node.type, prompt, node.skillIds);
      const duration = Date.now() - start;

      addUsage(execResult.tokenUsage);

      results.set(nodeId, execResult.text);
      completed.add(nodeId);
      running.delete(nodeId);
      nodeResults.push({
        nodeId,
        status: "done",
        result: execResult.text,
        duration,
        tokenUsage: execResult.tokenUsage,
        skillIds: execResult.skillIds,
      });
      onEvent("node-done", nodeId, {
        result: execResult.text,
        duration,
        tokenUsage: execResult.tokenUsage,
      });
    } catch (err) {
      const duration = Date.now() - start;
      const error = err instanceof Error ? err.message : "Unknown error";

      completed.add(nodeId);
      running.delete(nodeId);
      nodeResults.push({ nodeId, status: "error", result: error, duration });
      onEvent("node-error", nodeId, { error, duration });
    }
  }

  // メインループ: 準備ができたノードを並列実行（同時実行数制限付き）
  while (completed.size < workflow.nodes.length) {
    const ready = getReadyNodes();

    if (ready.length === 0 && running.size === 0) {
      // デッドロック: 循環参照等
      break;
    }

    if (ready.length === 0) {
      // 実行中のノードの完了を待つ
      await new Promise((resolve) => setTimeout(resolve, 100));
      continue;
    }

    // 同時実行数を制限
    const batch = ready.slice(0, maxConcurrent - running.size);
    if (batch.length === 0) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      continue;
    }

    await Promise.all(batch.map((id) => executeNode(id)));
  }

  return nodeResults;
}

/** DAG実行結果からトークン合計を計算 */
export function sumTokenUsage(nodeResults: NodeResult[]): TokenUsage {
  return nodeResults.reduce(
    (acc, r) => {
      if (r.tokenUsage) {
        acc.inputTokens += r.tokenUsage.inputTokens;
        acc.outputTokens += r.tokenUsage.outputTokens;
        acc.totalTokens += r.tokenUsage.totalTokens;
      }
      return acc;
    },
    { inputTokens: 0, outputTokens: 0, totalTokens: 0 }
  );
}
