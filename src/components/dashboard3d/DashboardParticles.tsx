"use client";

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const PARTICLE_COUNT = 1500;
const SPREAD = 80;

const vertexShader = `
  attribute float aSize;
  attribute vec3 aColor;
  varying vec3 vColor;
  void main() {
    vColor = aColor;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (200.0 / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const fragmentShader = `
  varying vec3 vColor;
  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    float alpha = smoothstep(0.5, 0.1, dist) * 0.5;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

interface DashboardParticlesProps {
  heartbeatActive: boolean;
  nodePositions: Array<{ x: number; y: number; z: number }>;
}

export default function DashboardParticles({
  heartbeatActive,
  nodePositions,
}: DashboardParticlesProps) {
  const pointsRef = useRef<THREE.Points>(null!);
  const rippleRef = useRef({ time: 0, active: false });
  const prevHeartbeat = useRef(false);

  const { positions, velocities, sizes, colors } = useMemo(() => {
    const pos = new Float32Array(PARTICLE_COUNT * 3);
    const vel = new Float32Array(PARTICLE_COUNT * 3);
    const sz = new Float32Array(PARTICLE_COUNT);
    const col = new Float32Array(PARTICLE_COUNT * 3);

    const cyberColor = new THREE.Color("#6a9eff");
    const accentColor = new THREE.Color("#a07aff");

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      pos[i * 3] = (Math.random() - 0.5) * SPREAD;
      pos[i * 3 + 1] = (Math.random() - 0.5) * SPREAD;
      pos[i * 3 + 2] = (Math.random() - 0.5) * SPREAD;
      vel[i * 3] = (Math.random() - 0.5) * 0.004;
      vel[i * 3 + 1] = (Math.random() - 0.5) * 0.004;
      vel[i * 3 + 2] = (Math.random() - 0.5) * 0.004;
      sz[i] = 0.06 + Math.random() * 0.12;

      const t = Math.random();
      const c = new THREE.Color().lerpColors(cyberColor, accentColor, t);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    return { positions: pos, velocities: vel, sizes: sz, colors: col };
  }, []);

  const shaderMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }, []);

  useFrame((_, delta) => {
    if (!pointsRef.current) return;
    const posAttr = pointsRef.current.geometry.getAttribute("position");
    const half = SPREAD / 2;

    // Heartbeat 検出
    if (heartbeatActive && !prevHeartbeat.current) {
      rippleRef.current = { time: 0, active: true };
    }
    prevHeartbeat.current = heartbeatActive;

    if (rippleRef.current.active) {
      rippleRef.current.time += delta;
      if (rippleRef.current.time > 3) rippleRef.current.active = false;
    }

    const nodePosVecs = nodePositions.map(
      (n) => new THREE.Vector3(n.x, n.y, n.z)
    );

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const ix = i * 3;
      let x = posAttr.getX(i) + velocities[ix];
      let y = posAttr.getY(i) + velocities[ix + 1];
      let z = posAttr.getZ(i) + velocities[ix + 2];

      // ノード重力
      for (const np of nodePosVecs) {
        const dx = np.x - x;
        const dy = np.y - y;
        const dz = np.z - z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq > 0.5 && distSq < 100) {
          const force = 0.00008 / distSq;
          velocities[ix] += dx * force;
          velocities[ix + 1] += dy * force;
          velocities[ix + 2] += dz * force;
        }
      }

      // Heartbeat 波紋
      if (rippleRef.current.active) {
        const dist = Math.sqrt(x * x + y * y + z * z);
        const rippleRadius = rippleRef.current.time * 8;
        const rippleDelta = Math.abs(dist - rippleRadius);
        if (rippleDelta < 2) {
          const pushForce = 0.02 * (1 - rippleDelta / 2);
          if (dist > 0.1) {
            velocities[ix] += (x / dist) * pushForce;
            velocities[ix + 1] += (y / dist) * pushForce;
            velocities[ix + 2] += (z / dist) * pushForce;
          }
        }
      }

      // 減衰
      velocities[ix] *= 0.998;
      velocities[ix + 1] *= 0.998;
      velocities[ix + 2] *= 0.998;

      // ワープ
      if (x > half) x = -half;
      if (x < -half) x = half;
      if (y > half) y = -half;
      if (y < -half) y = half;
      if (z > half) z = -half;
      if (z < -half) z = half;

      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} material={shaderMaterial}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
        <bufferAttribute
          attach="attributes-aSize"
          args={[sizes, 1]}
        />
        <bufferAttribute
          attach="attributes-aColor"
          args={[colors, 3]}
        />
      </bufferGeometry>
    </points>
  );
}
