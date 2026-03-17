"use client";

import { useRef, useEffect, useMemo, useCallback } from "react";
import { useDashboard3DStore } from "@/store/dashboard3d-store";
import { buildDashboardGraph } from "@/lib/dashboard-layout";
import type { Workflow } from "@/types/workflow";

// 3d-force-graph + SpriteText (no TS types — dynamic import)
let ForceGraph3D: any = null;
let SpriteText: any = null;

const STATUS_COLORS: Record<string, string> = {
  idle: "#6a9eff",
  running: "#f5c842",
  success: "#2ecc8a",
  error: "#ff5270",
};

const CATEGORY_COLORS: Record<string, string> = {
  marketing: "#FF8C00",
  research: "#00E676",
  content: "#B388FF",
  development: "#22D3EE",
  analytics: "#FFD700",
};

interface Dashboard3DViewProps {
  workflows: Workflow[];
  projects: Array<{ id: string; name: string; currentPhase?: string }>;
  recentRuns: Array<{ workflowId: string; status: string }>;
  skills?: Array<{ id: string; name: string }>;
}

export default function Dashboard3DView({
  workflows,
  projects,
  recentRuns,
  skills,
}: Dashboard3DViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<any>(null);
  const setSelectedNode = useDashboard3DStore((s) => s.setSelectedNode);
  const setHoveredNode = useDashboard3DStore((s) => s.setHoveredNode);

  const { nodes, edges } = useMemo(
    () => buildDashboardGraph(projects, workflows, recentRuns, skills),
    [projects, workflows, recentRuns, skills]
  );

  // 3d-force-graph 用のデータ形式に変換
  const graphData = useMemo(() => ({
    nodes: nodes.map((n) => ({
      id: n.id,
      name: n.label,
      type: n.type,
      status: n.status,
      category: n.category,
      val: n.type === "core" ? 30 : n.type === "category" ? 15 : 5,
    })),
    links: edges.map((e) => ({
      source: e.source,
      target: e.target,
    })),
  }), [nodes, edges]);

  const getNodeColor = useCallback((node: any) => {
    if (node.type === "core") return "#a07aff";
    if (node.type === "category" && node.category) {
      return CATEGORY_COLORS[node.category] || "#6a9eff";
    }
    return STATUS_COLORS[node.status] || "#6a9eff";
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;

    // Dynamic import (no SSR)
    Promise.all([
      import("3d-force-graph"),
      import("three-spritetext"),
    ]).then(([fg, st]) => {
      ForceGraph3D = fg.default;
      SpriteText = st.default;

      if (graphRef.current) {
        // 既存のインスタンスを破棄
        graphRef.current._destructor?.();
      }

      const Graph = ForceGraph3D()(containerRef.current!)
        .backgroundColor("#07090f")
        .graphData(graphData)
        // ノード描画: 球体 + SpriteTextラベル
        .nodeRelSize(4)
        .nodeColor(getNodeColor)
        .nodeOpacity(0.85)
        .nodeThreeObjectExtend(true)
        .nodeThreeObject((node: any) => {
          const sprite = new SpriteText(node.name);
          sprite.material.depthWrite = false;
          sprite.color = getNodeColor(node);
          sprite.textHeight = node.type === "core" ? 3 : node.type === "category" ? 2.5 : 1.8;
          sprite.backgroundColor = "rgba(7, 9, 15, 0.6)";
          sprite.padding = 1;
          sprite.borderRadius = 2;
          return sprite;
        })
        .nodeLabel("")  // デフォルトのHTMLツールチップを無効化（SpriteTextがあるので）
        // リンク描画
        .linkColor(() => "rgba(106, 158, 255, 0.3)")
        .linkWidth(0.5)
        .linkOpacity(0.4)
        .linkDirectionalParticles(2)
        .linkDirectionalParticleWidth(1)
        .linkDirectionalParticleColor(() => "#6a9eff")
        .linkDirectionalParticleSpeed(0.005)
        // フォース設定（ノード間距離の確保）
        .d3Force("charge", null)
        .d3Force("link", null)
        // イベント
        .onNodeClick((node: any) => {
          setSelectedNode(node.id);
          // クリックでカメラフォーカス
          const distance = 40;
          const distRatio = 1 + distance / Math.hypot(node.x, node.y, node.z);
          Graph.cameraPosition(
            { x: node.x * distRatio, y: node.y * distRatio, z: node.z * distRatio },
            node,
            2000
          );
        })
        .onNodeHover((node: any) => {
          setHoveredNode(node?.id ?? null);
          if (containerRef.current) {
            containerRef.current.style.cursor = node ? "pointer" : "default";
          }
        });

      // フォース調整（TTP: 3d-force-graphのexampleパターン）
      Graph.d3Force("charge")?.strength(-120);
      Graph.d3Force("link")?.distance((link: any) => {
        const s = link.source;
        const t = link.target;
        if (s.type === "core" || t.type === "core") return 80;
        if (s.type === "category" || t.type === "category") return 50;
        return 30;
      });

      graphRef.current = Graph;
    });

    return () => {
      if (graphRef.current) {
        graphRef.current._destructor?.();
        graphRef.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // データ更新時にグラフを更新
  useEffect(() => {
    if (graphRef.current) {
      graphRef.current.graphData(graphData);
    }
  }, [graphData]);

  return (
    <div
      ref={containerRef}
      className="w-full"
      style={{ height: "60vh", background: "#07090f" }}
    />
  );
}
