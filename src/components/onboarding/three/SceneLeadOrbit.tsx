"use client";

import React, { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import type { QualityTier } from "@/lib/onboarding/quality-tier";
import { ViewportCanvas } from "./ViewportCanvas";

const LEAD_COLORS = ["#10B981", "#F59E0B", "#38BDF8", "#8B5CF6", "#34D399"];

function LeadOrbitRig({
  questionCount,
  quality,
}: {
  questionCount: number;
  quality: QualityTier;
}) {
  const cardRef = useRef<THREE.Group | null>(null);
  const orbitRef = useRef<THREE.Group | null>(null);

  const count = Math.min(5, Math.max(3, questionCount));

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (cardRef.current) {
      cardRef.current.rotation.y = Math.sin(t * 0.5) * 0.24;
      cardRef.current.rotation.x = Math.cos(t * 0.4) * 0.08;
    }
    if (orbitRef.current) {
      orbitRef.current.rotation.y = t * 0.55;
      orbitRef.current.rotation.z = Math.sin(t * 0.35) * 0.12;
    }
  });

  return (
    <group>
      {/* Glass CRM Card */}
      <group ref={cardRef}>
        <RoundedBox args={[1.65, 1.0, 0.08]} radius={0.08} smoothness={quality === "high" ? 4 : 2}>
          <meshPhysicalMaterial
            color="#1E1B4B"
            transparent
            opacity={0.78}
            roughness={0.18}
            metalness={0.25}
          />
        </RoundedBox>
        {/* Top Header Accent */}
        <mesh position={[-0.36, 0.24, 0.05]}>
          <boxGeometry args={[0.68, 0.1, 0.02]} />
          <meshStandardMaterial color="#8B5CF6" emissive="#7C3AED" emissiveIntensity={0.6} />
        </mesh>
        <mesh position={[0, -0.1, 0.05]}>
          <boxGeometry args={[1.28, 0.07, 0.02]} />
          <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={0.35} />
        </mesh>
      </group>

      {/* Orbiting Lead Score Spheres */}
      <group ref={orbitRef}>
        {Array.from({ length: count }).map((_, i) => {
          const angle = (i / count) * Math.PI * 2;
          const color = LEAD_COLORS[i % LEAD_COLORS.length];
          return (
            <mesh
              key={i}
              position={[Math.cos(angle) * 1.45, Math.sin(angle * 2) * 0.25, Math.sin(angle) * 1.45]}
            >
              <sphereGeometry args={[0.14, 16, 16]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.7} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

export default function SceneLeadOrbit({
  questionCount,
  quality,
  dpr,
  onContextLost,
}: {
  questionCount: number;
  quality: QualityTier;
  dpr: [number, number];
  onContextLost?: () => void;
}) {
  return (
    <ViewportCanvas
      quality={quality}
      dpr={dpr}
      cameraPosition={[0, 0.2, 4.1]}
      enableBloom={quality === "high"}
      onContextLost={onContextLost}
    >
      <LeadOrbitRig questionCount={questionCount} quality={quality} />
    </ViewportCanvas>
  );
}
