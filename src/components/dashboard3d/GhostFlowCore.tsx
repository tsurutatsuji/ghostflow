"use client";

import { useRef, useMemo, useState, useCallback } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { Ring } from "@react-three/drei";
import * as THREE from "three";
import DashboardNodeLabel from "./DashboardNodeLabel";

interface GhostFlowCoreProps {
  position: [number, number, number];
  isSelected: boolean;
  heartbeatActive: boolean;
  onClick: () => void;
}

export default function GhostFlowCore({
  position,
  isSelected,
  heartbeatActive,
  onClick,
}: GhostFlowCoreProps) {
  const meshRef = useRef<THREE.Mesh>(null!);
  const shieldRef = useRef<THREE.Mesh>(null!);
  const ringsRef = useRef<THREE.Group>(null!);
  const glowRef = useRef<THREE.Mesh>(null!);
  const [hovered, setHovered] = useState(false);
  const birthTimeRef = useRef<number | null>(null);

  const coreRadius = 0.9;

  // 3本のリング（GHOST v2の7本から簡略化、カラーをGhostFlowテーマに変更）
  const ringConfigs = useMemo(
    () => [
      {
        innerR: 1.4, outerR: 1.5,
        tiltX: 0, tiltY: 0, tiltZ: 0,
        speedX: 0.5, speedY: 0.2, speedZ: 0.08,
        color: "#6a9eff", opacity: 0.3,
      },
      {
        innerR: 1.65, outerR: 1.73,
        tiltX: Math.PI * 0.35, tiltY: 0.5, tiltZ: 0,
        speedX: -0.15, speedY: 0.45, speedZ: 0.3,
        color: "#a07aff", opacity: 0.22,
      },
      {
        innerR: 1.9, outerR: 1.97,
        tiltX: Math.PI * 0.55, tiltY: -0.3, tiltZ: 0.8,
        speedX: 0.3, speedY: -0.35, speedZ: 0.2,
        color: "#6a9eff", opacity: 0.18,
      },
    ],
    []
  );

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onClick();
    },
    [onClick]
  );

  useFrame((state) => {
    if (!meshRef.current) return;
    const t = state.clock.getElapsedTime();

    if (birthTimeRef.current === null) birthTimeRef.current = t;
    const age = t - birthTimeRef.current;
    const isBirth = age < 3;

    let scale = 1;
    if (heartbeatActive || isBirth) {
      const pulseSpeed = isBirth ? 6 : 8;
      const pulseAmp = isBirth ? 0.08 * Math.max(0, 1 - age / 3) : 0.1;
      scale = 1 + Math.sin(t * pulseSpeed) * pulseAmp;
    }
    scale *= hovered ? 1.08 : 1;
    scale *= isSelected ? 1.12 : 1;
    meshRef.current.scale.setScalar(scale);

    // コア内部発光
    const mat = meshRef.current.material as THREE.MeshStandardMaterial;
    const slowPulse = Math.sin(t * 0.8) * 0.15;
    mat.emissiveIntensity = 0.5 + slowPulse + (hovered ? 0.2 : 0) + (isSelected ? 0.3 : 0);

    // 外殻シールド
    if (shieldRef.current) {
      const shieldMat = shieldRef.current.material as THREE.MeshStandardMaterial;
      shieldMat.opacity = 0.06 + Math.sin(t * 0.5) * 0.02;
      shieldRef.current.rotation.y = t * 0.05;
      shieldRef.current.rotation.x = t * 0.03;
    }

    // 内部グロー
    if (glowRef.current) {
      glowRef.current.scale.setScalar(1.0 + Math.sin(t * 0.6) * 0.05);
      const glowMat = glowRef.current.material as THREE.MeshBasicMaterial;
      glowMat.opacity = 0.12 + Math.sin(t * 0.8) * 0.04;
    }

    // リング回転
    if (ringsRef.current) {
      ringsRef.current.children.forEach((ring, i) => {
        const cfg = ringConfigs[i];
        if (!cfg) return;
        ring.rotation.x = cfg.tiltX + t * cfg.speedX;
        ring.rotation.y = cfg.tiltY + t * cfg.speedY;
        ring.rotation.z = cfg.tiltZ + t * cfg.speedZ;
      });
    }
  });

  const coreColor = "#6a9eff";
  const emissiveColor = new THREE.Color("#a07aff");

  return (
    <group position={position}>
      {/* 内部グロー球 */}
      <mesh ref={glowRef}>
        <sphereGeometry args={[coreRadius * 1.6, 32, 32]} />
        <meshBasicMaterial
          color={coreColor}
          transparent
          opacity={0.12}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* メイン球体 */}
      <mesh
        ref={meshRef}
        onClick={handleClick}
        onPointerOver={() => setHovered(true)}
        onPointerOut={() => setHovered(false)}
      >
        <sphereGeometry args={[coreRadius, 48, 48]} />
        <meshStandardMaterial
          color="#0f1219"
          emissive={emissiveColor}
          emissiveIntensity={0.5}
          transparent
          opacity={0.92}
          roughness={0.1}
          metalness={0.8}
        />
      </mesh>

      {/* 外殻シールド wireframe */}
      <mesh ref={shieldRef}>
        <icosahedronGeometry args={[coreRadius * 2.2, 1]} />
        <meshStandardMaterial
          color={coreColor}
          emissive={emissiveColor}
          emissiveIntensity={0.3}
          transparent
          opacity={0.06}
          wireframe
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* 3重リング */}
      <group ref={ringsRef}>
        {ringConfigs.map((cfg, i) => (
          <Ring key={i} args={[coreRadius * cfg.innerR, coreRadius * cfg.outerR, 96]}>
            <meshBasicMaterial
              color={cfg.color}
              transparent
              opacity={cfg.opacity}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </Ring>
        ))}
      </group>

      <DashboardNodeLabel
        text="GhostFlow"
        position={[0, -(coreRadius * 2.5 + 0.3), 0]}
        color={isSelected ? "#6a9eff" : "#dde4f8"}
      />
    </group>
  );
}
