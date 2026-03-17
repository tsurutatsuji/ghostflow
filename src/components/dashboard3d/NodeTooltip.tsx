"use client";

import type { Dashboard3DNode } from "@/store/dashboard3d-store";

const STATUS_LABELS: Record<Dashboard3DNode["status"], { text: string; color: string }> = {
  idle: { text: "待機中", color: "#6a9eff" },
  running: { text: "実行中", color: "#f5c842" },
  success: { text: "成功", color: "#2ecc8a" },
  error: { text: "エラー", color: "#ff5270" },
};

const TYPE_LABELS: Record<Dashboard3DNode["type"], string> = {
  core: "コア",
  category: "カテゴリ",
  project: "プロジェクト",
  workflow: "ワークフロー",
};

interface NodeTooltipProps {
  node: Dashboard3DNode;
  style: React.CSSProperties;
}

export default function NodeTooltip({ node, style }: NodeTooltipProps) {
  const statusInfo = STATUS_LABELS[node.status];

  return (
    <div
      style={style}
      className="absolute pointer-events-none z-50 bg-surface/95 backdrop-blur-sm border border-border rounded-lg px-3 py-2 shadow-lg min-w-[140px]"
    >
      <div className="text-text text-[0.8rem] font-medium mb-1">{node.label}</div>
      <div className="flex items-center gap-2 text-[0.65rem]">
        <span className="text-text-dim">{TYPE_LABELS[node.type]}</span>
        <span className="text-text-dim">·</span>
        <span style={{ color: statusInfo.color }}>{statusInfo.text}</span>
      </div>
    </div>
  );
}
