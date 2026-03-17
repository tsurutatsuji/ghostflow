"use client";

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import * as THREE from "three";

interface DashboardEdgeProps {
  start: [number, number, number];
  end: [number, number, number];
  active?: boolean;
  heartbeatActive?: boolean;
  trunk?: boolean;
}

const PARTICLE_COUNT = 12;

export default function DashboardEdge({
  start,
  end,
  active = false,
  heartbeatActive = false,
  trunk = false,
}: DashboardEdgeProps) {
  const particlesRef = useRef<THREE.Points>(null!);

  const { positions, phases } = useMemo(() => {
    const pos = new Float32Array(PARTICLE_COUNT * 3);
    const ph = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      ph[i] = i / PARTICLE_COUNT;
      const t = ph[i];
      pos[i * 3] = start[0] + (end[0] - start[0]) * t;
      pos[i * 3 + 1] = start[1] + (end[1] - start[1]) * t;
      pos[i * 3 + 2] = start[2] + (end[2] - start[2]) * t;
    }
    return { positions: pos, phases: ph };
  }, [start, end]);

  useFrame((state) => {
    if (!particlesRef.current) return;
    const t = state.clock.getElapsedTime();
    const speed = heartbeatActive ? 1.0 : active ? 0.8 : 0;
    const posAttr = particlesRef.current.geometry.getAttribute("position");

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const phase = (phases[i] + t * speed) % 1;
      posAttr.setXYZ(
        i,
        start[0] + (end[0] - start[0]) * phase,
        start[1] + (end[1] - start[1]) * phase,
        start[2] + (end[2] - start[2]) * phase
      );
    }
    posAttr.needsUpdate = true;
  });

  const glowOpacity = heartbeatActive ? 0.5 : active ? 0.6 : 0.1;
  const mainOpacity = heartbeatActive ? 0.7 : active ? 0.8 : 0.2;
  const particleOpacity = heartbeatActive ? 0.9 : active ? 0.9 : 0.4;

  const linePoints: [number, number, number][] = [start, end];

  return (
    <group>
      {/* Glow レイヤー */}
      <Line
        points={linePoints}
        color={active ? "#f5c842" : "#6a9eff"}
        lineWidth={active ? 3 : trunk ? 2 : 1}
        transparent
        opacity={trunk ? glowOpacity * 1.5 : glowOpacity}
      />

      {/* メインライン */}
      <Line
        points={linePoints}
        color={active ? "#f5c842" : "#a07aff"}
        lineWidth={active ? 2 : trunk ? 1.2 : 0.5}
        transparent
        opacity={trunk ? mainOpacity * 1.3 : mainOpacity}
      />

      {/* 流れるパーティクル */}
      <points ref={particlesRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[positions, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          color={active ? "#f5c842" : "#6a9eff"}
          size={active ? 0.1 : 0.05}
          transparent
          opacity={particleOpacity}
          sizeAttenuation
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>
    </group>
  );
}
