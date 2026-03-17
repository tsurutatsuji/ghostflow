"use client";

import { useMemo, useCallback } from "react";
import { useDashboard3DStore } from "@/store/dashboard3d-store";
import type { Dashboard3DNode, Dashboard3DEdge } from "@/store/dashboard3d-store";
import { computeDashboardLayout } from "@/lib/dashboard-layout";
import GhostFlowCore from "./GhostFlowCore";
import DashboardNode from "./DashboardNode";
import DashboardEdge from "./DashboardEdge";
import DashboardParticles from "./DashboardParticles";

interface DashboardGraphProps {
  nodes: Dashboard3DNode[];
  edges: Dashboard3DEdge[];
  onNodeClick: (id: string) => void;
  onNodeHover: (id: string | null) => void;
}

export default function DashboardGraph({
  nodes,
  edges,
  onNodeClick,
  onNodeHover,
}: DashboardGraphProps) {
  const selectedNodeId = useDashboard3DStore((s) => s.selectedNodeId);
  const heartbeatActive = useDashboard3DStore((s) => s.heartbeatActive);

  // レイアウト計算
  const positionedNodes = useMemo(
    () => computeDashboardLayout(nodes, edges),
    [nodes, edges]
  );

  // ノード位置マップ
  const posMap = useMemo(() => {
    const map = new Map<string, [number, number, number]>();
    positionedNodes.forEach((n) => {
      map.set(n.id, [n.x ?? 0, n.y ?? 0, n.z ?? 0]);
    });
    return map;
  }, [positionedNodes]);

  // パーティクル用ノード位置配列
  const nodePositions = useMemo(
    () =>
      positionedNodes
        .filter((n) => n.x !== undefined)
        .map((n) => ({ x: n.x!, y: n.y!, z: n.z! })),
    [positionedNodes]
  );

  const handleCoreClick = useCallback(() => {
    onNodeClick("ghostflow-core");
  }, [onNodeClick]);

  return (
    <>
      {/* 背景パーティクル */}
      <DashboardParticles
        heartbeatActive={heartbeatActive}
        nodePositions={nodePositions}
      />

      {/* エッジ */}
      {edges.map((edge) => {
        const startPos = posMap.get(edge.source);
        const endPos = posMap.get(edge.target);
        if (!startPos || !endPos) return null;

        const sourceNode = positionedNodes.find((n) => n.id === edge.source);
        const targetNode = positionedNodes.find((n) => n.id === edge.target);
        const isActive = sourceNode?.status === "running" || targetNode?.status === "running";
        const isTrunk = sourceNode?.type === "core";

        return (
          <DashboardEdge
            key={edge.id}
            start={startPos}
            end={endPos}
            active={isActive}
            heartbeatActive={heartbeatActive}
            trunk={isTrunk}
          />
        );
      })}

      {/* ノード */}
      {positionedNodes.map((node) => {
        const pos: [number, number, number] = [
          node.x ?? 0,
          node.y ?? 0,
          node.z ?? 0,
        ];

        if (node.type === "core") {
          return (
            <GhostFlowCore
              key={node.id}
              position={pos}
              isSelected={selectedNodeId === node.id}
              heartbeatActive={heartbeatActive}
              onClick={handleCoreClick}
            />
          );
        }

        return (
          <DashboardNode
            key={node.id}
            node={node}
            position={pos}
            isSelected={selectedNodeId === node.id}
            heartbeatActive={heartbeatActive}
            onClick={onNodeClick}
          />
        );
      })}
    </>
  );
}
