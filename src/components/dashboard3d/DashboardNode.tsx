"use client";

import { useRef, useState, useCallback, useMemo } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { Ring } from "@react-three/drei";
import * as THREE from "three";
import DashboardNodeLabel from "./DashboardNodeLabel";
import type { Dashboard3DNode } from "@/store/dashboard3d-store";

import type { DashboardCategory } from "@/store/dashboard3d-store";

const STATUS_COLORS: Record<Dashboard3DNode["status"], { emissive: string; intensity: number }> = {
  idle: { emissive: "#6a9eff", intensity: 0.3 },
  running: { emissive: "#f5c842", intensity: 1.0 },
  success: { emissive: "#2ecc8a", intensity: 0.7 },
  error: { emissive: "#ff5270", intensity: 0.8 },
};

const CATEGORY_COLORS: Record<DashboardCategory, { emissive: string; intensity: number }> = {
  marketing: { emissive: "#FF8C00", intensity: 0.5 },
  research: { emissive: "#00E676", intensity: 0.5 },
  content: { emissive: "#B388FF", intensity: 0.5 },
  development: { emissive: "#22D3EE", intensity: 0.5 },
  analytics: { emissive: "#FFD700", intensity: 0.5 },
};


interface DashboardNodeProps {
  node: Dashboard3DNode;
  position: [number, number, number];
  isSelected: boolean;
  heartbeatActive: boolean;
  onClick: (id: string) => void;
}

export default function DashboardNode({
  node,
  position,
  isSelected,
  heartbeatActive,
  onClick,
}: DashboardNodeProps) {
  const meshRef = useRef<THREE.Mesh>(null!);
  const ringsRef = useRef<THREE.Group>(null!);
  const [hovered, setHovered] = useState(false);

  const useStatusColor = node.status === "running" || node.status === "error";
  const { emissive, intensity } = useStatusColor
    ? STATUS_COLORS[node.status]
    : node.category && CATEGORY_COLORS[node.category]
      ? CATEGORY_COLORS[node.category]
      : STATUS_COLORS[node.status];
  const radius = node.type === "category" ? 0.55 : node.type === "project" ? 0.5 : 0.35;
  const ringCount = node.type === "category" ? 2 : node.type === "project" ? 1 : 0;

  const ringConfigs = useMemo(() => {
    if (ringCount === 0) return [];
    return Array.from({ length: ringCount }, (_, i) => {
      const t = i / Math.max(ringCount - 1, 1);
      return {
        innerR: 1.3 + t * 0.5,
        outerR: 1.3 + t * 0.5 + 0.07,
        tiltX: Math.PI * (0.2 + t * 0.6),
        tiltY: t * 0.8 - 0.4,
        speedX: (0.3 + t * 0.2) * (i % 2 === 0 ? 1 : -1),
        speedY: (0.2 + t * 0.15) * (i % 2 === 0 ? -1 : 1),
        opacity: 0.2 - t * 0.04,
      };
    });
  }, [ringCount]);

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onClick(node.id);
    },
    [node.id, onClick]
  );

  useFrame((state) => {
    if (!meshRef.current) return;
    const t = state.clock.getElapsedTime();

    let breathe = 1;
    if (heartbeatActive) {
      breathe = 1 + Math.sin(t * 8) * 0.1;
    } else if (node.status === "running") {
      breathe = 1 + Math.sin(t * 3) * 0.15;
    }

    const scale = breathe * (hovered ? 1.12 : 1) * (isSelected ? 1.15 : 1);
    meshRef.current.scale.setScalar(scale);

    if (node.status === "running" && meshRef.current.material) {
      const mat = meshRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = intensity + Math.sin(t * 3) * 0.4;
    }

    if (ringsRef.current) {
      ringsRef.current.children.forEach((ring, i) => {
        const cfg = ringConfigs[i];
        if (!cfg) return;
        ring.rotation.x = cfg.tiltX + t * cfg.speedX;
        ring.rotation.y = cfg.tiltY + t * cfg.speedY;
      });
    }
  });

  const emissiveColor = new THREE.Color(emissive);

  return (
    <group position={position}>
      {/* メイン球体 */}
      <mesh
        ref={meshRef}
        onClick={handleClick}
        onPointerOver={() => setHovered(true)}
        onPointerOut={() => setHovered(false)}
      >
        <sphereGeometry args={[radius, 32, 32]} />
        <meshStandardMaterial
          color={emissive}
          emissive={emissiveColor}
          emissiveIntensity={intensity + (hovered ? 0.3 : 0) + (isSelected ? 0.4 : 0)}
          transparent
          opacity={0.85}
          roughness={0.2}
          metalness={0.5}
        />
      </mesh>

      {/* プロジェクトノード用リング */}
      {ringConfigs.length > 0 && (
        <group ref={ringsRef}>
          {ringConfigs.map((cfg, i) => (
            <Ring key={i} args={[radius * cfg.innerR, radius * cfg.outerR, 64]}>
              <meshBasicMaterial
                color={emissive}
                transparent
                opacity={node.status === "running" ? cfg.opacity * 2.5 : cfg.opacity}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </Ring>
          ))}
        </group>
      )}

      {/* ステータスグロー */}
      {node.status === "running" && (
        <pointLight color="#f5c842" intensity={3.0} distance={8} decay={2} />
      )}
      {node.status === "error" && (
        <pointLight color="#ff5270" intensity={2.0} distance={6} decay={2} />
      )}

      {/* カテゴリノードのみラベル表示（リーフノードはホバーのツールチップで確認） */}
      {node.type === "category" && (
        <DashboardNodeLabel
          text={node.label}
          position={[0, -(radius + 0.5), 0]}
          color={node.status === "running" ? "#f5c842" : node.status === "error" ? "#ff5270" : isSelected ? "#6a9eff" : "#dde4f8"}
        />
      )}
    </group>
  );
}
