export type NodeType = "ai" | "http" | "code" | "condition";

/** Claude CLI から取得したトークン消費量 */
export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface WorkflowNode {
  id: string;
  label: string;
  prompt: string;
  /** ノードタイプ（デフォルト: "ai"） */
  type?: NodeType;
  /** ノードの実行状態 */
  status?: "idle" | "running" | "done" | "error";
  /** 実行結果テキスト */
  result?: string;
  /** キャンバス上の位置 */
  x?: number;
  y?: number;
  /** 手動選択されたスキルID（未指定時は自動選択） */
  skillIds?: string[];
}

export interface WorkflowEdge {
  from: string;
  to: string;
}

export interface Workflow {
  id: string;
  name: string;
  description: string;
  nodes: WorkflowNode[];
  /** ノード間の接続。未定義なら nodes の順番で直列実行 */
  edges?: WorkflowEdge[];
  enabled: boolean;
  createdAt: string;
  lastRunAt?: string;
  lastStatus?: "success" | "error" | "running";
  /** cron式スケジュール（例: "0 9 * * *" = 毎日9時） */
  cron?: string;
  /** WF全体のトークン上限（超過で残りノードをスキップ） */
  tokenLimit?: number;
}

export interface HistoryEntry {
  id: string;
  workflowId: string;
  startedAt: string;
  finishedAt?: string;
  status: "success" | "error" | "running";
  duration?: number;
  /** WF全体のトークン消費量 */
  totalTokenUsage?: TokenUsage;
  nodeResults: {
    nodeId: string;
    status: "done" | "error";
    result: string;
    duration: number;
    /** このノードのトークン消費量 */
    tokenUsage?: TokenUsage;
  }[];
}

/** edges が無い場合、nodes 配列から直列 edges を生成 */
export function getEdges(wf: Workflow): WorkflowEdge[] {
  if (wf.edges && wf.edges.length > 0) return wf.edges;
  const edges: WorkflowEdge[] = [];
  for (let i = 0; i < wf.nodes.length - 1; i++) {
    edges.push({ from: wf.nodes[i].id, to: wf.nodes[i + 1].id });
  }
  return edges;
}

/** 指定ノードの親ノードIDを取得 */
export function getParentIds(nodeId: string, edges: WorkflowEdge[]): string[] {
  return edges.filter((e) => e.to === nodeId).map((e) => e.from);
}

/** 指定ノードの子ノードIDを取得 */
export function getChildIds(nodeId: string, edges: WorkflowEdge[]): string[] {
  return edges.filter((e) => e.from === nodeId).map((e) => e.to);
}

/** ルートノード（親なし）を取得 */
export function getRootIds(nodes: WorkflowNode[], edges: WorkflowEdge[]): string[] {
  const hasParent = new Set(edges.map((e) => e.to));
  return nodes.map((n) => n.id).filter((id) => !hasParent.has(id));
}
