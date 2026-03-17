"use client";

import { Billboard, Text } from "@react-three/drei";

interface DashboardNodeLabelProps {
  text: string;
  position: [number, number, number];
  color?: string;
}

export default function DashboardNodeLabel({
  text,
  position,
  color = "#dde4f8",
}: DashboardNodeLabelProps) {
  return (
    <Billboard position={position} follow lockX={false} lockY={false} lockZ={false}>
      <Text
        font="https://cdn.jsdelivr.net/npm/@fontsource/noto-sans-jp@5.1.0/files/noto-sans-jp-japanese-400-normal.woff"
        fontSize={0.35}
        color={color}
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.02}
        outlineColor="#0a0a12"
      >
        {text}
      </Text>
    </Billboard>
  );
}
