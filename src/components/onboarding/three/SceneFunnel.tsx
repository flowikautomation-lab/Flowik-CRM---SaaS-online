"use client";

import React, { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import type { QualityTier } from "@/lib/onboarding/quality-tier";
import { ViewportCanvas } from "./ViewportCanvas";

function FunnelRig({
  stageColors,
  quality,
}: {
  stageColors: string[];
  quality: QualityTier;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const items = stageColors.slice(0, 6);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (!groupRef.current) return;
    groupRef.current.rotation.y = Math.sin(t * 0.45) * 0.32;
    groupRef.current.position.y = Math.sin(t * 1.4) * 0.06;
  });

  return (
    <group ref={groupRef}>
      {items.map((col, idx) => {
        const y = (items.length - 1) * 0.22 - idx * 0.44;
        const width = 1.9 - idx * 0.22;
        return (
          <RoundedBox
            key={`${idx}-${col}`}
            position={[0, y, 0]}
            args={[Math.max(0.7, width), 0.3, 0.72]}
            radius={0.05}
            smoothness={quality === "high" ? 3 : 2}
          >
            <meshStandardMaterial
              color={col || "#8B5CF6"}
              emissive={col || "#7C3AED"}
              emissiveIntensity={0.32}
              metalness={0.25}
              roughness={0.3}
            />
          </RoundedBox>
        );
      })}
    </group>
  );
}

export default function SceneFunnel({
  stageColors,
  quality,
  dpr,
  onContextLost,
}: {
  stageColors: string[];
  quality: QualityTier;
  dpr: [number, number];
  onContextLost?: () => void;
}) {
  return (
    <ViewportCanvas
      quality={quality}
      dpr={dpr}
      cameraPosition={[0, 0.2, 4.3]}
      enableBloom={quality === "high"}
      onContextLost={onContextLost}
    >
      <FunnelRig stageColors={stageColors} quality={quality} />
    </ViewportCanvas>
  );
}
