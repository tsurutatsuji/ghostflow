"use client";

import { useEffect, useState, useCallback, useRef, use } from "react";
import Link from "next/link";
import { useWorkflowStore } from "@/store/workflow-store";
import { useLangStore } from "@/store/lang-store";
import { t } from "@/lib/i18n";
import type { Workflow, WorkflowNode, NodeType } from "@/types/workflow";
import { getEdges, getChildIds, getParentIds, getRootIds } from "@/types/workflow";
import { inferNodeType } from "@/lib/infer-node-type";

type NodeStatus = "idle" | "running" | "done" | "error";

interface NodeState {
  status: NodeStatus;
  result?: string;
}

const NODE_W = 200;
const NODE_H = 80;
const GAP_X = 80;
const GAP_Y = 100;

/* ── ノードの初期位置を自動レイアウト ── */
function autoLayout(workflow: Workflow): Record<string, { x: number; y: number }> {
  const edges = getEdges(workflow);
  const positions: Record<string, { x: number; y: number }> = {};

  // トポロジカルレベルを計算
  const levels: Record<string, number> = {};
  const roots = getRootIds(workflow.nodes, edges);

  function assignLevel(nodeId: string, level: number) {
    if (levels[nodeId] !== undefined && levels[nodeId] >= level) return;
    levels[nodeId] = level;
    const children = getChildIds(nodeId, edges);
    for (const cid of children) {
      assignLevel(cid, level + 1);
    }
  }

  for (const rid of roots) {
    assignLevel(rid, 0);
  }

  // レベルが未設定のノードを末尾に
  for (const node of workflow.nodes) {
    if (levels[node.id] === undefined) {
      levels[node.id] = 0;
    }
  }

  // レベルごとにグループ化
  const byLevel: Record<number, string[]> = {};
  for (const node of workflow.nodes) {
    const lv = levels[node.id];
    if (!byLevel[lv]) byLevel[lv] = [];
    byLevel[lv].push(node.id);
  }

  const maxLevel = Math.max(...Object.keys(byLevel).map(Number), 0);

  for (let lv = 0; lv <= maxLevel; lv++) {
    const ids = byLevel[lv] || [];
    const totalHeight = ids.length * NODE_H + (ids.length - 1) * GAP_Y;
    const startY = -totalHeight / 2 + NODE_H / 2;

    ids.forEach((id, i) => {
      positions[id] = {
        x: lv * (NODE_W + GAP_X),
        y: startY + i * (NODE_H + GAP_Y),
      };
    });
  }

  return positions;
}

/* ── 展開パネル（Notion風フルスクリーンオーバーレイ） ── */
type ExpandedPanel = "input" | "prompt" | "output" | null;

function ExpandedOverlay({
  panel,
  title,
  lang,
  onClose,
  children,
}: {
  panel: ExpandedPanel;
  title: string;
  lang: "ja" | "en";
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!panel) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [panel, onClose]);

  if (!panel) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 animate-fade-in"
      onClick={(e) => { e.stopPropagation(); onClose(); }}
    >
      <div
        className="w-[90vw] max-w-[1000px] h-[85vh] flex flex-col border border-border bg-bg animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-border shrink-0">
          <span className="text-text text-[0.9rem]">{title}</span>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center text-text-dim hover:text-text transition-colors text-[0.85rem]"
          >
            {lang === "ja" ? "閉じる" : "close"}
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}

/* ── Node Editor モーダル ── */
function NodeEditor({
  workflow,
  nodeId,
  nodeStates,
  lang,
  onSave,
  onClose,
  onRunNode,
  nodeRunning,
}: {
  workflow: Workflow;
  nodeId: string;
  nodeStates: Record<string, NodeState>;
  lang: "ja" | "en";
  onSave: (updated: Workflow) => void;
  onClose: () => void;
  onRunNode: (nodeId: string) => void;
  nodeRunning: boolean;
}) {
  const node = workflow.nodes.find((n) => n.id === nodeId);
  const [label, setLabel] = useState(node?.label || "");
  const [prompt, setPrompt] = useState(node?.prompt || "");
  const [nodeType, setNodeType] = useState<NodeType>(node?.type || "ai");
  const [userExplicitType, setUserExplicitType] = useState(!!node?.type);
  const [saved, setSaved] = useState(false);
  const [expanded, setExpanded] = useState<ExpandedPanel>(null);

  // プロンプトからノードタイプを自動推定
  const inferredType = prompt.trim() ? inferNodeType(prompt) : "ai";

  useEffect(() => {
    const n = workflow.nodes.find((nd) => nd.id === nodeId);
    if (n) {
      setLabel(n.label);
      setPrompt(n.prompt);
      setNodeType(n.type || "ai");
      setUserExplicitType(!!n.type);
      setSaved(false);
    }
  }, [nodeId, workflow]);

  if (!node) return null;

  const edges = getEdges(workflow);
  const parentIds = getParentIds(nodeId, edges);
  const parentNode = parentIds.length > 0 ? workflow.nodes.find((n) => n.id === parentIds[0]) : null;
  const prevResult = parentNode ? nodeStates[parentNode.id]?.result : null;
  const currentResult = nodeStates[nodeId]?.result;

  const handleSave = () => {
    // ユーザーが明示的にタイプを選んでいなければ、自動判別を適用
    const finalType = userExplicitType ? nodeType : inferredType;
    if (!userExplicitType && finalType !== nodeType) {
      setNodeType(finalType);
    }
    const updatedNodes = workflow.nodes.map((n) =>
      n.id === nodeId
        ? { ...n, label, prompt, type: finalType }
        : n
    );
    onSave({ ...workflow, nodes: updatedNodes });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const inputLabel = lang === "ja" ? "入力" : "input";
  const outputLabel = lang === "ja" ? "出力" : "output";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-[95vw] max-w-[1600px] h-[90vh] flex flex-col border border-border bg-bg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ヘッダー */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-border shrink-0">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="bg-transparent border-b border-border focus:border-cyber/40 outline-none text-text px-1 text-[0.9rem]"
            placeholder={t("node_label", lang)}
          />
          <div className="flex items-center gap-3">
            {/* ノードタイプ選択 */}
            <div className="flex items-center gap-1">
              {(["ai", "http", "code", "condition"] as const).map((nt) => (
                <button
                  key={nt}
                  onClick={() => { setNodeType(nt); setUserExplicitType(true); }}
                  className={`px-2.5 py-1.5 border text-[0.75rem] transition-colors ${
                    nodeType === nt
                      ? nt === "ai"
                        ? "border-running text-running"
                        : "border-success text-success"
                      : "border-border text-text-dim hover:text-text"
                  }`}
                  title={
                    nt === "ai" ? "Claude AI (LLM使用)" :
                    nt === "http" ? "HTTP API (LLM不使用)" :
                    nt === "code" ? "コード実行 (LLM不使用)" :
                    "条件分岐 (LLM不使用)"
                  }
                >
                  {nt === "ai" ? "AI" : nt.toUpperCase()}
                </button>
              ))}
            </div>
            {/* LLM使用/不使用バッジ */}
            <span className={`px-2 py-1 text-[0.65rem] border ${
              nodeType === "ai"
                ? "border-running/40 text-running"
                : "border-success/40 text-success"
            }`}>
              {nodeType === "ai" ? "LLM" : "NO LLM"}
            </span>
            {/* 自動判別ヒント: AIが選択されているがHTTP/Codeで実行可能な場合 */}
            {nodeType === "ai" && inferredType !== "ai" && prompt.trim() && (
              <button
                onClick={() => { setNodeType(inferredType); setUserExplicitType(true); }}
                className="px-2 py-1 text-[0.65rem] border border-success/40 text-success hover:bg-success/10 transition-colors"
                title={lang === "ja"
                  ? `このプロンプトは ${inferredType.toUpperCase()} ノードで実行できます（トークン節約）`
                  : `This prompt can run as ${inferredType.toUpperCase()} node (saves tokens)`}
              >
                {lang === "ja"
                  ? `${inferredType.toUpperCase()} で実行可能`
                  : `Can use ${inferredType.toUpperCase()}`}
              </button>
            )}
            <button
              onClick={() => onRunNode(nodeId)}
              disabled={nodeRunning}
              className={`px-4 py-2 border transition-colors text-[0.85rem] ${
                nodeRunning
                  ? "border-border text-text-dim cursor-not-allowed"
                  : "border-border text-cyber hover:bg-surface-hover"
              }`}
            >
              {nodeRunning
                ? (lang === "ja" ? "実行中..." : "running...")
                : (lang === "ja" ? "▶ 実行" : "▶ run")}
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 border border-border text-cyber hover:bg-surface-hover transition-colors text-[0.85rem]"
            >
              {saved ? t("node_saved", lang) : t("node_save", lang)}
            </button>
            <button
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center text-text-dim hover:text-text transition-colors"
            >
              x
            </button>
          </div>
        </div>

        {/* 3カラム */}
        <div className="flex-1 flex min-h-0">
          {/* 入力 */}
          <div
            className="flex-1 flex flex-col min-w-0 border-r border-border cursor-pointer hover:bg-surface-hover/50 transition-colors"
            onClick={() => setExpanded("input")}
          >
            <div className="flex items-center px-4 py-2 border-b border-border shrink-0">
              <span className="text-text-dim text-[0.85rem]">
                {parentNode ? `${parentNode.label} → ${inputLabel}` : inputLabel}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3">
              {prevResult ? (
                <pre className="text-[0.9rem] text-text whitespace-pre-wrap leading-relaxed">{prevResult}</pre>
              ) : (
                <span className="text-text-dim text-[0.85rem]">
                  {lang === "ja"
                    ? parentNode ? "まだ実行されていません" : "最初のステップです"
                    : parentNode ? "not yet executed" : "first step"}
                </span>
              )}
            </div>
          </div>

          {/* プロンプト */}
          <div
            className="flex-[2] flex flex-col min-w-0 border-r border-border bg-surface cursor-pointer hover:bg-surface-hover/50 transition-colors"
            onClick={() => setExpanded("prompt")}
          >
            <div className="flex items-center px-4 py-2 border-b border-border shrink-0">
              <span className="text-text-dim text-[0.85rem]">{t("node_prompt", lang)}</span>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3">
              <pre className="text-[0.9rem] text-text whitespace-pre-wrap leading-relaxed">
                {prompt || (lang === "ja" ? "プロンプトを入力..." : "enter prompt...")}
              </pre>
            </div>
          </div>

          {/* 出力 */}
          <div
            className="flex-1 flex flex-col min-w-0 cursor-pointer hover:bg-surface-hover/50 transition-colors"
            onClick={() => setExpanded("output")}
          >
            <div className="flex items-center px-4 py-2 border-b border-border shrink-0">
              <span className="text-text-dim text-[0.85rem]">{outputLabel}</span>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3">
              {currentResult ? (
                <pre className="text-[0.9rem] text-text whitespace-pre-wrap leading-relaxed">{currentResult}</pre>
              ) : (
                <span className="text-text-dim text-[0.85rem]">
                  {lang === "ja" ? "まだ実行されていません" : "not yet executed"}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 展開オーバーレイ（Notion風） */}
      <ExpandedOverlay
        panel={expanded}
        title={
          expanded === "input"
            ? (parentNode ? `${parentNode.label} → ${inputLabel}` : inputLabel)
            : expanded === "prompt"
            ? t("node_prompt", lang)
            : outputLabel
        }
        lang={lang}
        onClose={() => setExpanded(null)}
      >
        {expanded === "input" && (
          <div className="px-6 py-4">
            {prevResult ? (
              <pre className="text-[0.9rem] text-text whitespace-pre-wrap leading-relaxed">{prevResult}</pre>
            ) : (
              <span className="text-text-dim text-[0.85rem]">
                {lang === "ja"
                  ? parentNode ? "まだ実行されていません" : "最初のステップです"
                  : parentNode ? "not yet executed" : "first step"}
              </span>
            )}
          </div>
        )}
        {expanded === "prompt" && (
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full h-full min-h-0 bg-bg px-6 py-4 outline-none resize-none leading-relaxed text-[0.9rem]"
            placeholder="{{prev}} で前のステップの結果を使えます"
          />
        )}
        {expanded === "output" && (
          <div className="px-6 py-4">
            {currentResult ? (
              <pre className="text-[0.9rem] text-text whitespace-pre-wrap leading-relaxed">{currentResult}</pre>
            ) : (
              <span className="text-text-dim text-[0.85rem]">
                {lang === "ja" ? "まだ実行されていません" : "not yet executed"}
              </span>
            )}
          </div>
        )}
      </ExpandedOverlay>
    </div>
  );
}

/* ── Main Page ── */
export default function WorkflowDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { workflows, history, fetchWorkflows, fetchHistory, updateWorkflow, runWorkflow } =
    useWorkflowStore();
  const { lang, toggle } = useLangStore();
  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [nodeStates, setNodeStates] = useState<Record<string, NodeState>>({});
  const [running, setRunning] = useState(false);
  const [lastRunSummary, setLastRunSummary] = useState<{ ai: number; nonAi: number; total: number } | null>(null);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [cronDraft, setCronDraft] = useState("");

  // ノード位置（ローカル状態）
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});

  // キャンバスのパン + ズーム
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const canvasRef = useRef<HTMLDivElement>(null);
  const isPanning = useRef(false);
  const panStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  // ノードドラッグ
  const dragging = useRef<{ nodeId: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const didDrag = useRef(false);
  const didCenter = useRef(false);

  // 接続ドラッグ（ノードの右端から線を引く）
  const connecting = useRef<{ fromId: string } | null>(null);
  const [connectLine, setConnectLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const positionsRef = useRef(positions);
  positionsRef.current = positions;
  const workflowRef = useRef(workflow);
  workflowRef.current = workflow;

  useEffect(() => {
    fetchWorkflows();
    fetchHistory(id);
  }, [id, fetchWorkflows, fetchHistory]);

  const didInitStates = useRef(false);
  useEffect(() => {
    const wf = workflows.find((w) => w.id === id);
    if (wf) {
      setWorkflow(wf);

      // nodeStatesは初回のみ初期化（実行結果を保持するため）
      if (!didInitStates.current) {
        didInitStates.current = true;
        const states: Record<string, NodeState> = {};
        for (const node of wf.nodes) {
          states[node.id] = { status: "idle" };
        }
        setNodeStates(states);
      } else {
        // ノード追加/削除時: 新ノードだけ追加、既存の結果は保持
        setNodeStates((prev) => {
          const next = { ...prev };
          for (const node of wf.nodes) {
            if (!next[node.id]) next[node.id] = { status: "idle" };
          }
          return next;
        });
      }

      // cron初期値
      if (wf.cron) setCronDraft(wf.cron);

      // 位置を復元 or 自動レイアウト
      const hasPositions = wf.nodes.some((n) => n.x !== undefined);
      if (hasPositions) {
        const pos: Record<string, { x: number; y: number }> = {};
        for (const n of wf.nodes) {
          pos[n.id] = { x: n.x || 0, y: n.y || 0 };
        }
        setPositions(pos);
      } else {
        setPositions(autoLayout(wf));
      }
    }
  }, [workflows, id]);

  // 初回のみ: キャンバス中央にパン
  useEffect(() => {
    if (didCenter.current) return;
    if (!canvasRef.current || Object.keys(positions).length === 0) return;
    didCenter.current = true;
    const rect = canvasRef.current.getBoundingClientRect();
    const xs = Object.values(positions).map((p) => p.x);
    const ys = Object.values(positions).map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs) + NODE_W) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys) + NODE_H) / 2;
    setPan({ x: rect.width / 2 - cx, y: rect.height / 2 - cy });
  }, [positions]);

  const handleSave = useCallback(async (updated: Workflow) => {
    setWorkflow(updated);
    await updateWorkflow(updated);
  }, [updateWorkflow]);

  const savePositions = useCallback(() => {
    const wf = workflowRef.current;
    const pos = positionsRef.current;
    if (!wf) return;
    const updatedNodes = wf.nodes.map((n) => ({
      ...n,
      x: pos[n.id]?.x ?? n.x ?? 0,
      y: pos[n.id]?.y ?? n.y ?? 0,
    }));
    const updated = { ...wf, nodes: updatedNodes };
    setWorkflow(updated);
    updateWorkflow(updated);
  }, [updateWorkflow]);

  const addNodeAfter = useCallback((afterId: string) => {
    if (!workflow) return;
    const newId = `n-${Date.now()}`;
    const newNode: WorkflowNode = {
      id: newId,
      label: lang === "ja" ? "新しいステップ" : "new step",
      prompt: "",
    };

    const edges = getEdges(workflow);
    const children = getChildIds(afterId, edges);
    const updatedNodes = [...workflow.nodes, newNode];

    let updatedEdges = edges.filter((e) => e.from !== afterId);
    updatedEdges.push({ from: afterId, to: newId });
    for (const cid of children) {
      updatedEdges.push({ from: newId, to: cid });
    }

    // 位置計算: afterIdの右に挿入
    const afterPos = positions[afterId] || { x: 0, y: 0 };
    const insertX = afterPos.x + NODE_W + GAP_X;
    const shift = NODE_W + GAP_X;

    // まず既存ノードでinsertX以降にあるものを全部右にずらす
    const newPos: Record<string, { x: number; y: number }> = {};
    for (const n of workflow.nodes) {
      const p = positions[n.id] || { x: 0, y: 0 };
      if (p.x >= insertX) {
        newPos[n.id] = { x: p.x + shift, y: p.y };
      } else {
        newPos[n.id] = { ...p };
      }
    }

    // 新ノードをinsertXに配置
    newPos[newId] = { x: insertX, y: afterPos.y };

    setPositions(newPos);

    // ノードにx,yを埋め込んで保存
    const nodesWithPos = updatedNodes.map((n) => ({
      ...n,
      x: newPos[n.id]?.x ?? 0,
      y: newPos[n.id]?.y ?? 0,
    }));
    handleSave({ ...workflow, nodes: nodesWithPos, edges: updatedEdges });
  }, [workflow, lang, handleSave, positions]);

  const branchAfter = useCallback((afterId: string) => {
    if (!workflow) return;
    const branchA: WorkflowNode = {
      id: `n-${Date.now()}-a`,
      label: lang === "ja" ? "分岐 A" : "branch A",
      prompt: "",
    };
    const branchB: WorkflowNode = {
      id: `n-${Date.now()}-b`,
      label: lang === "ja" ? "分岐 B" : "branch B",
      prompt: "",
    };

    const edges = getEdges(workflow);
    const children = getChildIds(afterId, edges);
    const updatedNodes = [...workflow.nodes, branchA, branchB];

    let updatedEdges = edges.filter((e) => e.from !== afterId);
    updatedEdges.push({ from: afterId, to: branchA.id });
    updatedEdges.push({ from: afterId, to: branchB.id });
    for (const cid of children) {
      updatedEdges.push({ from: branchA.id, to: cid });
    }

    const afterPos = positions[afterId] || { x: 0, y: 0 };
    const insertX = afterPos.x + NODE_W + GAP_X;
    const shift = NODE_W + GAP_X;

    // 既存ノードでinsertX以降を右にずらす
    const newPos: Record<string, { x: number; y: number }> = {};
    for (const n of workflow.nodes) {
      const p = positions[n.id] || { x: 0, y: 0 };
      if (p.x >= insertX) {
        newPos[n.id] = { x: p.x + shift, y: p.y };
      } else {
        newPos[n.id] = { ...p };
      }
    }

    newPos[branchA.id] = { x: insertX, y: afterPos.y - (NODE_H + GAP_Y) / 2 };
    newPos[branchB.id] = { x: insertX, y: afterPos.y + (NODE_H + GAP_Y) / 2 };

    setPositions(newPos);

    const nodesWithPos = updatedNodes.map((n) => ({
      ...n,
      x: newPos[n.id]?.x ?? 0,
      y: newPos[n.id]?.y ?? 0,
    }));
    handleSave({ ...workflow, nodes: nodesWithPos, edges: updatedEdges });
  }, [workflow, lang, handleSave, positions]);

  const deleteNode = useCallback((nodeId: string) => {
    if (!workflow || workflow.nodes.length <= 1) return;

    const edges = getEdges(workflow);
    const parentIds = getParentIds(nodeId, edges);
    const childIds = getChildIds(nodeId, edges);

    let updatedEdges = edges.filter((e) => e.from !== nodeId && e.to !== nodeId);
    for (const pid of parentIds) {
      for (const cid of childIds) {
        updatedEdges.push({ from: pid, to: cid });
      }
    }

    const updatedNodes = workflow.nodes.filter((n) => n.id !== nodeId);
    if (selectedNode === nodeId) setSelectedNode(null);

    const newPos = { ...positions };
    delete newPos[nodeId];
    setPositions(newPos);

    handleSave({ ...workflow, nodes: updatedNodes, edges: updatedEdges });
  }, [workflow, selectedNode, handleSave, positions]);

  const handleRun = useCallback(async () => {
    if (!workflow || running) return;
    setRunning(true);
    setSelectedNode(null);

    const states: Record<string, NodeState> = {};
    for (const node of workflow.nodes) {
      states[node.id] = { status: "idle" };
    }
    setNodeStates(states);

    try {
      await runWorkflow(id, (nodeId, status, result) => {
        setNodeStates((prev) => ({
          ...prev,
          [nodeId]: {
            status: status as NodeStatus,
            result: result || prev[nodeId]?.result,
          },
        }));
      });
    } catch {
      // handled
    } finally {
      setRunning(false);
      // トークン使用量サマリーを計算
      if (workflow) {
        const aiCount = workflow.nodes.filter((n) => !n.type || n.type === "ai").length;
        const nonAiCount = workflow.nodes.length - aiCount;
        setLastRunSummary({ ai: aiCount, nonAi: nonAiCount, total: workflow.nodes.length });
      }
    }
  }, [workflow, running, id, runWorkflow]);

  const [nodeRunning, setNodeRunning] = useState(false);

  const handleRunNode = useCallback(async (nodeId: string) => {
    if (!workflow || nodeRunning) return;

    const node = workflow.nodes.find((n) => n.id === nodeId);
    if (!node || !node.prompt) return;

    const edges = getEdges(workflow);
    const parentIds = getParentIds(nodeId, edges);
    let resolvedPrompt = node.prompt;
    if (parentIds.length > 0) {
      const prevResult = nodeStates[parentIds[0]]?.result || "";
      resolvedPrompt = resolvedPrompt.replace(/\{\{prev\}\}/g, prevResult);
    }

    setNodeRunning(true);
    setNodeStates((prev) => ({
      ...prev,
      [nodeId]: { status: "running", result: "" },
    }));

    try {
      const res = await fetch(`/api/workflows/${id}/run-node`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId, prompt: resolvedPrompt, nodeType: node.type || "ai", skillIds: node.skillIds }),
      });

      const reader = res.body?.getReader();
      if (!reader) throw new Error("no reader");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const match = line.match(/^data: (.+)$/);
          if (!match) continue;
          try {
            const event = JSON.parse(match[1]);
            if (event.type === "text") {
              setNodeStates((prev) => ({
                ...prev,
                [nodeId]: { status: "running", result: (prev[nodeId]?.result || "") + event.text },
              }));
            } else if (event.type === "done") {
              setNodeStates((prev) => ({
                ...prev,
                [nodeId]: { status: "done", result: event.result },
              }));
            } else if (event.type === "error") {
              setNodeStates((prev) => ({
                ...prev,
                [nodeId]: { status: "error", result: event.error },
              }));
            }
          } catch { /* skip */ }
        }
      }
    } catch {
      setNodeStates((prev) => ({
        ...prev,
        [nodeId]: { status: "error", result: "実行に失敗しました" },
      }));
    } finally {
      setNodeRunning(false);
    }
  }, [workflow, nodeRunning, id, nodeStates]);

  const openCli = () => {
    fetch("/api/open-cli", { method: "POST" });
  };

  // 接続開始（ノード右端のハンドルからドラッグ）
  const startConnect = useCallback((fromId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    connecting.current = { fromId };
    const pos = positionsRef.current[fromId] || { x: 0, y: 0 };
    const x1 = pos.x + NODE_W;
    const y1 = pos.y + NODE_H / 2;
    setConnectLine({ x1, y1, x2: x1, y2: y1 });
  }, []);

  // 接続完了（ノード左端にドロップ）
  const finishConnect = useCallback((toId: string) => {
    if (!connecting.current || !workflow) return;
    const fromId = connecting.current.fromId;
    connecting.current = null;
    setConnectLine(null);

    if (fromId === toId) return;

    // 既に接続済みなら何もしない
    const edges = getEdges(workflow);
    if (edges.some((e) => e.from === fromId && e.to === toId)) return;

    const updatedEdges = [...edges, { from: fromId, to: toId }];
    handleSave({ ...workflow, edges: updatedEdges });
  }, [workflow, handleSave]);

  // マウスイベント: キャンバスパン + ノードドラッグ + 接続ドラッグ
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (dragging.current || connecting.current) return;
    isPanning.current = true;
    panStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  }, [pan]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (connecting.current) {
      // 接続線をマウスに追従（ズーム考慮）
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect) {
        setConnectLine((prev) => prev ? {
          ...prev,
          x2: (e.clientX - rect.left - pan.x) / zoom,
          y2: (e.clientY - rect.top - pan.y) / zoom,
        } : null);
      }
    } else if (dragging.current) {
      const { nodeId, startX, startY, origX, origY } = dragging.current;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) didDrag.current = true;
      setPositions((prev) => ({
        ...prev,
        [nodeId]: {
          x: origX + dx,
          y: origY + dy,
        },
      }));
    } else if (isPanning.current) {
      setPan({
        x: panStart.current.panX + (e.clientX - panStart.current.x),
        y: panStart.current.panY + (e.clientY - panStart.current.y),
      });
    }
  }, [pan, zoom]);

  const handleMouseUp = useCallback(() => {
    if (connecting.current) {
      // ノード外でマウスを離した → キャンセル
      connecting.current = null;
      setConnectLine(null);
    }
    if (dragging.current) {
      savePositions();
      dragging.current = null;
    }
    isPanning.current = false;
  }, [savePositions]);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.05 : 0.05;
    setZoom((z) => Math.min(2, Math.max(0.2, z + delta)));
  }, []);

  const startNodeDrag = useCallback((nodeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    didDrag.current = false;
    const pos = positions[nodeId] || { x: 0, y: 0 };
    dragging.current = { nodeId, startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y };
  }, [positions]);

  if (!workflow) {
    return (
      <div className="min-h-screen px-8 py-10 text-text-dim">
        {t("loading", lang)}<span className="animate-blink">_</span>
      </div>
    );
  }

  const edges = getEdges(workflow);

  // ノードのボーダー色
  const borderColor = (nodeId: string) => {
    const st = nodeStates[nodeId]?.status || "idle";
    switch (st) {
      case "running": return "var(--color-running)";
      case "done": return "var(--color-success)";
      case "error": return "var(--color-error)";
      default: return selectedNode === nodeId ? "rgba(34,211,238,0.6)" : "var(--color-border)";
    }
  };

  const statusLabel = (nodeId: string) => {
    const st = nodeStates[nodeId]?.status || "idle";
    switch (st) {
      case "running": return <span className="text-running text-[0.7rem] animate-blink">run</span>;
      case "done": return <span className="text-success text-[0.7rem]">ok</span>;
      case "error": return <span className="text-error text-[0.7rem]">err</span>;
      default: return <span className="text-text-dim text-[0.7rem]">--</span>;
    }
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-border shrink-0">
        <div className="flex items-center gap-3 text-text-dim">
          <Link href="/" className="hover:text-text transition-colors">{t("workflows", lang)}</Link>
          <span>/</span>
          {editingName ? (
            <input
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleSave({ ...workflow, name: nameDraft });
                  setEditingName(false);
                } else if (e.key === "Escape") {
                  setEditingName(false);
                }
              }}
              onBlur={() => {
                if (nameDraft.trim() && nameDraft !== workflow.name) {
                  handleSave({ ...workflow, name: nameDraft });
                }
                setEditingName(false);
              }}
              autoFocus
              className="bg-transparent border-b border-cyber/40 outline-none text-text px-1"
            />
          ) : (
            <button
              onClick={() => { setNameDraft(workflow.name); setEditingName(true); }}
              className="text-text hover:text-cyber transition-colors"
            >
              {workflow.name}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { setShowSchedule(!showSchedule); setShowHistory(false); }}
            className={`px-3 py-2 border transition-colors text-[0.85rem] ${
              showSchedule ? "border-text-dim text-text" : "border-border text-text-dim hover:text-text hover:bg-surface-hover"
            }`}
          >
            {lang === "ja" ? "予約" : "schedule"}
          </button>
          <button
            onClick={() => { setShowHistory(!showHistory); setShowSchedule(false); }}
            className={`px-3 py-2 border transition-colors text-[0.85rem] ${
              showHistory ? "border-text-dim text-text" : "border-border text-text-dim hover:text-text hover:bg-surface-hover"
            }`}
          >
            {lang === "ja" ? "履歴" : "history"}
          </button>
          <button
            onClick={openCli}
            className="px-3 py-2 border border-border text-text-dim hover:text-text hover:bg-surface-hover transition-colors text-[0.85rem]"
          >
            {">_"}
          </button>
          <button
            onClick={handleRun}
            disabled={running}
            className={`px-4 py-2 border transition-colors ${
              running
                ? "border-border text-text-dim cursor-not-allowed"
                : "border-border text-text hover:bg-surface-hover active:bg-surface"
            }`}
          >
            {running ? (lang === "ja" ? "実行中..." : "running...") : (lang === "ja" ? "▶ 実行" : "▶ run")}
          </button>
          <button
            onClick={toggle}
            className="px-3 py-2 border border-border text-text-dim hover:text-text hover:bg-surface-hover transition-colors text-[0.85rem]"
          >
            {t("lang_label", lang)}
          </button>
          {/* トークン使用量サマリー（実行完了後に表示） */}
          {lastRunSummary && !running && (
            <div className="flex items-center gap-2 ml-2 text-[0.75rem]">
              <span className="text-running">AI: {lastRunSummary.ai}/{lastRunSummary.total}</span>
              <span className="text-success">NO LLM: {lastRunSummary.nonAi}/{lastRunSummary.total}</span>
              {lastRunSummary.nonAi > 0 && (
                <span className="text-text-dim">
                  ({Math.round((lastRunSummary.nonAi / lastRunSummary.total) * 100)}%{lang === "ja" ? " 節約" : " saved"})
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 履歴パネル */}
      {showHistory && (
        <div className="border-b border-border bg-surface animate-fade-in max-h-[40vh] overflow-y-auto">
          <div className="px-6 py-3">
            <h3 className="text-[0.85rem] text-text-dim mb-3">{lang === "ja" ? "実行履歴" : "execution history"}</h3>
            {history.length === 0 ? (
              <p className="text-text-dim text-[0.8rem]">{lang === "ja" ? "まだ実行されていません" : "no executions yet"}</p>
            ) : (
              <div className="space-y-2">
                {history.map((entry) => {
                  const startDate = new Date(entry.startedAt);
                  const dateStr = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, "0")}-${String(startDate.getDate()).padStart(2, "0")}`;
                  const timeStr = `${String(startDate.getHours()).padStart(2, "0")}:${String(startDate.getMinutes()).padStart(2, "0")}:${String(startDate.getSeconds()).padStart(2, "0")}`;
                  const durationSec = entry.duration ? (entry.duration / 1000).toFixed(1) : "--";
                  const statusColor = entry.status === "success" ? "text-success" : entry.status === "error" ? "text-error" : "text-cyber";
                  const statusText = entry.status === "success" ? "ok" : entry.status === "error" ? "err" : "run";

                  return (
                    <div key={entry.id} className="flex items-center gap-4 px-3 py-2 border border-border hover:bg-surface-hover transition-colors text-[0.8rem]">
                      <span className="text-text-dim shrink-0">{dateStr}</span>
                      <span className="text-text shrink-0">{timeStr}</span>
                      <span className={`${statusColor} shrink-0 w-8`}>{statusText}</span>
                      <span className="text-text-dim shrink-0">{durationSec}s</span>
                      <span className="text-text-dim truncate">
                        {entry.nodeResults.length} {lang === "ja" ? "ノード" : "nodes"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* スケジュールパネル */}
      {showSchedule && (
        <div className="border-b border-border bg-surface animate-fade-in">
          <div className="px-6 py-4">
            <h3 className="text-[0.85rem] text-text-dim mb-3">{lang === "ja" ? "スケジュール設定" : "schedule settings"}</h3>
            <div className="flex items-center gap-3 mb-3">
              <span className="text-[0.8rem] text-text-dim shrink-0">cron:</span>
              <input
                type="text"
                value={cronDraft}
                onChange={(e) => setCronDraft(e.target.value)}
                placeholder="0 9 * * *"
                className="bg-bg border border-border px-3 py-2 outline-none focus:border-cyber/40 transition-colors text-[0.85rem] text-text w-48"
              />
              <button
                onClick={() => {
                  if (workflow) {
                    handleSave({ ...workflow, cron: cronDraft || undefined });
                  }
                }}
                className="px-3 py-2 border border-border text-text-dim hover:text-text hover:bg-surface-hover transition-colors text-[0.8rem]"
              >
                {lang === "ja" ? "保存" : "save"}
              </button>
              {workflow?.cron && (
                <button
                  onClick={() => {
                    setCronDraft("");
                    if (workflow) handleSave({ ...workflow, cron: undefined });
                  }}
                  className="px-3 py-2 border border-border text-text-dim hover:text-error hover:border-error/40 transition-colors text-[0.8rem]"
                >
                  {lang === "ja" ? "解除" : "clear"}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[0.75rem] text-text-dim">{lang === "ja" ? "プリセット:" : "presets:"}</span>
              {[
                { label: lang === "ja" ? "毎時" : "hourly", cron: "0 * * * *" },
                { label: lang === "ja" ? "毎日9時" : "daily 9am", cron: "0 9 * * *" },
                { label: lang === "ja" ? "毎日21時" : "daily 9pm", cron: "0 21 * * *" },
                { label: lang === "ja" ? "平日9時" : "weekdays 9am", cron: "0 9 * * 1-5" },
                { label: lang === "ja" ? "毎週月曜" : "weekly Mon", cron: "0 9 * * 1" },
              ].map((preset) => (
                <button
                  key={preset.cron}
                  onClick={() => setCronDraft(preset.cron)}
                  className={`px-2 py-1 border text-[0.75rem] transition-colors ${
                    cronDraft === preset.cron
                      ? "border-text-dim text-text"
                      : "border-border text-text-dim hover:text-text hover:bg-surface-hover"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            {workflow?.cron && (
              <p className="mt-3 text-[0.75rem] text-text-dim">
                {lang === "ja" ? "現在の設定:" : "current:"} <span className="text-text">{workflow.cron}</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Canvas */}
      <div
        ref={canvasRef}
        className="flex-1 relative overflow-hidden cursor-grab active:cursor-grabbing select-none"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
      >
        {/* パン + ズーム変換レイヤー */}
        <div
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: "0 0" }}
          className="absolute inset-0"
        >
          {/* SVG エッジ線 */}
          <svg className="absolute inset-0 w-full h-full" style={{ overflow: "visible" }}>
            {edges.map((edge) => {
              const from = positions[edge.from];
              const to = positions[edge.to];
              if (!from || !to) return null;

              const x1 = from.x + NODE_W;
              const y1 = from.y + NODE_H / 2;
              const x2 = to.x;
              const y2 = to.y + NODE_H / 2;
              const mx = (x1 + x2) / 2;
              const d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;

              return (
                <g key={`${edge.from}-${edge.to}`}>
                  {/* 透明な太い当たり判定 */}
                  <path
                    d={d}
                    stroke="transparent"
                    strokeWidth={12}
                    fill="none"
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!workflow) return;
                      const updatedEdges = edges.filter(
                        (ed) => !(ed.from === edge.from && ed.to === edge.to)
                      );
                      handleSave({ ...workflow, edges: updatedEdges });
                    }}
                  />
                  {/* 表示用の線 */}
                  <path
                    d={d}
                    stroke="var(--color-border)"
                    strokeWidth={2}
                    fill="none"
                    className="pointer-events-none"
                  />
                </g>
              );
            })}
            {/* 接続中の仮線 */}
            {connectLine && (
              <path
                d={`M ${connectLine.x1} ${connectLine.y1} C ${(connectLine.x1 + connectLine.x2) / 2} ${connectLine.y1}, ${(connectLine.x1 + connectLine.x2) / 2} ${connectLine.y2}, ${connectLine.x2} ${connectLine.y2}`}
                stroke="#666666"
                strokeWidth={2}
                strokeDasharray="6 4"
                fill="none"
                opacity={0.8}
              />
            )}
          </svg>

          {/* ノード */}
          {workflow.nodes.map((node) => {
            const pos = positions[node.id];
            if (!pos) return null;

            return (
              <div
                key={node.id}
                className="absolute group"
                style={{
                  left: pos.x,
                  top: pos.y,
                  width: NODE_W,
                  height: NODE_H,
                }}
              >
                {/* ノード本体 */}
                <div
                  className={`w-full h-full border-2 bg-surface hover:bg-surface-hover transition-all cursor-pointer flex items-center justify-center p-3 relative ${
                    nodeStates[node.id]?.status === "running" ? "animate-pulse-border" : ""
                  }`}
                  style={{ borderColor: borderColor(node.id) }}
                  onMouseDown={(e) => startNodeDrag(node.id, e)}
                  onClick={() => { if (!didDrag.current) setSelectedNode(selectedNode === node.id ? null : node.id); }}
                >
                  <span className="absolute top-1.5 right-2">{statusLabel(node.id)}</span>
                  <span className={`absolute top-1.5 left-2 text-[0.6rem] px-1 border ${
                    !node.type || node.type === "ai"
                      ? "border-running/40 text-running"
                      : "border-success/40 text-success"
                  }`}>
                    {(node.type || "ai").toUpperCase()}
                  </span>
                  <div className="text-[0.85rem] text-center leading-tight mt-1">{node.label}</div>
                </div>

                {/* 削除ボタン */}
                {workflow.nodes.length > 1 && (
                  <button
                    onClick={(e) => { e.stopPropagation(); deleteNode(node.id); }}
                    className="absolute -top-2 -right-2 w-5 h-5 flex items-center justify-center bg-bg border border-border text-text-dim hover:text-error hover:border-error/40 transition-all text-[0.65rem] opacity-0 group-hover:opacity-100"
                  >
                    x
                  </button>
                )}

                {/* 出力ハンドル（右端） — ドラッグで接続線を引く */}
                <div
                  onMouseDown={(e) => startConnect(node.id, e)}
                  className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3 h-3 rounded-full border-2 border-border bg-bg hover:border-cyber hover:bg-cyber/20 cursor-crosshair transition-colors opacity-0 group-hover:opacity-100 z-10"
                />

                {/* 入力ハンドル（左端） — ドロップ先 */}
                <div
                  onMouseUp={(e) => { e.stopPropagation(); finishConnect(node.id); }}
                  className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full border-2 border-border bg-bg hover:border-cyber hover:bg-cyber/20 cursor-crosshair transition-colors opacity-0 group-hover:opacity-100 z-10"
                />

                {/* + ボタン（右下、ホバー時表示） */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    addNodeAfter(node.id);
                  }}
                  className="absolute -right-4 top-1/2 -translate-y-1/2 translate-x-full w-6 h-6 flex items-center justify-center border border-border text-text-dim hover:text-cyber hover:border-cyber/40 bg-bg transition-all text-[0.7rem] opacity-0 group-hover:opacity-100"
                >
                  +
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Node Editor モーダル */}
      {selectedNode && workflow && (
        <NodeEditor
          workflow={workflow}
          nodeId={selectedNode}
          nodeStates={nodeStates}
          lang={lang}
          onSave={handleSave}
          onClose={() => setSelectedNode(null)}
          onRunNode={handleRunNode}
          nodeRunning={nodeRunning}
        />
      )}
    </div>
  );
}
