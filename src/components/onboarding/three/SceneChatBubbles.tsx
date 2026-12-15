"use client";

import React, { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import type { QualityTier } from "@/lib/onboarding/quality-tier";
import { ViewportCanvas } from "./ViewportCanvas";

function ChatBubblesRig({
  leadTemp,
  quality,
}: {
  leadTemp: "hot" | "warm" | "cold";
  quality: QualityTier;
}) {
  const leftBubbleRef = useRef<THREE.Group | null>(null);
  const rightBubbleRef = useRef<THREE.Group | null>(null);

  const aiColor =
    leadTemp === "hot" ? "#10B981" : leadTemp === "warm" ? "#F59E0B" : "#8B5CF6";

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (leftBubbleRef.current) {
      leftBubbleRef.current.position.y = -0.18 + Math.sin(t * 2.0) * 0.1;
      leftBubbleRef.current.rotation.y = 0.25 + Math.sin(t * 0.7) * 0.12;
    }
    if (rightBubbleRef.current) {
      rightBubbleRef.current.position.y = 0.22 + Math.cos(t * 2.0) * 0.1;
      rightBubbleRef.current.rotation.y = -0.25 + Math.cos(t * 0.7) * 0.12;
    }
  });

  return (
    <group>
      {/* Customer Message Bubble */}
      <group ref={leftBubbleRef} position={[-0.78, -0.18, 0]}>
        <RoundedBox args={[1.15, 0.56, 0.22]} radius={0.1} smoothness={quality === "high" ? 3 : 2}>
          <meshStandardMaterial color="#246BFF" emissive="#1D4ED8" emissiveIntensity={0.4} />
        </RoundedBox>
      </group>

      {/* AI Reply Bubble */}
      <group ref={rightBubbleRef} position={[0.78, 0.22, 0.18]}>
        <RoundedBox args={[1.25, 0.62, 0.22]} radius={0.1} smoothness={quality === "high" ? 3 : 2}>
          <meshStandardMaterial color={aiColor} emissive={aiColor} emissiveIntensity={0.45} />
        </RoundedBox>
      </group>
    </group>
  );
}

export default function SceneChatBubbles({
  leadTemp,
  quality,
  dpr,
  onContextLost,
}: {
  leadTemp: "hot" | "warm" | "cold";
  quality: QualityTier;
  dpr: [number, number];
  onContextLost?: () => void;
}) {
  return (
    <ViewportCanvas
      quality={quality}
      dpr={dpr}
      cameraPosition={[0, 0.1, 3.9]}
      enableBloom={quality === "high"}
      onContextLost={onContextLost}
    >
      <ChatBubblesRig leadTemp={leadTemp} quality={quality} />
    </ViewportCanvas>
  );
}
