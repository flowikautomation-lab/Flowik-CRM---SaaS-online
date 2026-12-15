"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { QualityTier } from "@/lib/onboarding/quality-tier";
import { ViewportCanvas } from "./ViewportCanvas";
import { createPlasmaOrbMaterial } from "./shaders";

function KnowledgeOrbRig({
  sourceCount,
  quality,
}: {
  sourceCount: number;
  quality: QualityTier;
}) {
  const orbRef = useRef<THREE.Mesh | null>(null);
  const docsGroupRef = useRef<THREE.Group | null>(null);

  const orbMat = useMemo(
    () =>
      createPlasmaOrbMaterial({
        colorA: "#7C3AED",
        colorB: "#38BDF8",
        displacement: quality === "high" ? 0.055 : 0.025,
        glow: 1.15,
      }),
    [quality]
  );

  useEffect(() => {
    const ready = sourceCount >= 2;
    orbMat.uniforms.uColorA.value.set(ready ? "#2563EB" : "#7C3AED");
    orbMat.uniforms.uColorB.value.set(ready ? "#10B981" : "#A78BFA");
  }, [orbMat, sourceCount]);

  useEffect(() => () => orbMat.dispose(), [orbMat]);

  const targetScale = Math.min(1.15, 0.72 + sourceCount * 0.09);
  const orbitCount = Math.min(5, Math.max(2, sourceCount + 1));

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    orbMat.uniforms.uTime.value = t;
    if (orbRef.current) {
      orbRef.current.rotation.y = t * 0.35;
      const cur = orbRef.current.scale.x;
      const next = cur + (targetScale - cur) * 0.06;
      orbRef.current.scale.setScalar(next);
    }
    if (docsGroupRef.current) {
      docsGroupRef.current.rotation.y = -t * 0.55;
      docsGroupRef.current.rotation.z = Math.sin(t * 0.4) * 0.14;
    }
  });

  const segs = quality === "high" ? 36 : 20;

  return (
    <group>
      <mesh ref={orbRef} material={orbMat}>
        <sphereGeometry args={[0.82, segs, segs]} />
      </mesh>

      <group ref={docsGroupRef}>
        {Array.from({ length: orbitCount }).map((_, idx) => {
          const angle = (idx / orbitCount) * Math.PI * 2;
          return (
            <mesh
              key={idx}
              position={[Math.cos(angle) * 1.45, Math.sin(angle * 2) * 0.25, Math.sin(angle) * 1.45]}
              rotation={[0.2, angle, 0.15]}
            >
              <boxGeometry args={[0.24, 0.32, 0.03]} />
              <meshStandardMaterial
                color="#E0E7FF"
                emissive="#8B5CF6"
                emissiveIntensity={0.4}
              />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

export default function SceneOrb({
  sourceCount,
  quality,
  dpr,
  onContextLost,
}: {
  sourceCount: number;
  quality: QualityTier;
  dpr: [number, number];
  onContextLost?: () => void;
}) {
  return (
    <ViewportCanvas
      quality={quality}
      dpr={dpr}
      cameraPosition={[0, 0.25, 3.8]}
      enableBloom={quality === "high"}
      onContextLost={onContextLost}
    >
      <KnowledgeOrbRig sourceCount={sourceCount} quality={quality} />
    </ViewportCanvas>
  );
}
