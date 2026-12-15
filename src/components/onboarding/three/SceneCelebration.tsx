"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { QualityTier } from "@/lib/onboarding/quality-tier";
import { ViewportCanvas } from "./ViewportCanvas";

const PARTICLE_COUNT = 96;

function CelebrationRig({ quality }: { quality: QualityTier }) {
  const gemRef = useRef<THREE.Mesh | null>(null);
  const pointsRef = useRef<THREE.Points | null>(null);

  const { geometry, velocities } = useMemo(() => {
    const count = quality === "high" ? PARTICLE_COUNT : 48;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const vels = new Float32Array(count * 3);
    const palette = [
      new THREE.Color("#8B5CF6"),
      new THREE.Color("#10B981"),
      new THREE.Color("#38BDF8"),
      new THREE.Color("#F59E0B"),
    ];

    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 0.6 + Math.random() * 1.1;

      positions[i * 3] = 0;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = 0;

      vels[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      vels[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * speed;
      vels[i * 3 + 2] = Math.cos(phi) * speed;

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return { geometry: geo, velocities: vels };
  }, [quality]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (gemRef.current) {
      gemRef.current.rotation.y = t * 0.9;
      gemRef.current.rotation.z = Math.sin(t * 0.7) * 0.15;
    }

    if (pointsRef.current) {
      const cycle = (t * 0.55) % 1.0;
      const posAttr = geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        posAttr.setXYZ(
          i,
          velocities[i * 3] * cycle * 2.1,
          velocities[i * 3 + 1] * cycle * 2.1 - cycle * cycle * 0.45,
          velocities[i * 3 + 2] * cycle * 2.1
        );
      }
      posAttr.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Founder Crystal Crest */}
      <mesh ref={gemRef}>
        <octahedronGeometry args={[0.72, 0]} />
        <meshStandardMaterial
          color="#10B981"
          emissive="#059669"
          emissiveIntensity={0.65}
          metalness={0.45}
          roughness={0.2}
        />
      </mesh>

      {/* Looping Procedural Particle Fireworks */}
      <points ref={pointsRef} geometry={geometry}>
        <pointsMaterial
          size={quality === "high" ? 0.085 : 0.07}
          vertexColors
          transparent
          opacity={0.9}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}

export default function SceneCelebration({
  quality,
  dpr,
  onContextLost,
}: {
  quality: QualityTier;
  dpr: [number, number];
  onContextLost?: () => void;
}) {
  return (
    <ViewportCanvas
      quality={quality}
      dpr={dpr}
      cameraPosition={[0, 0, 3.8]}
      enableBloom={quality === "high"}
      onContextLost={onContextLost}
    >
      <CelebrationRig quality={quality} />
    </ViewportCanvas>
  );
}
