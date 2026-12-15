"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { FloState } from "@config/onboarding";
import type { QualityTier } from "@/lib/onboarding/quality-tier";
import { ViewportCanvas } from "./ViewportCanvas";
import { createFloCoreMaterial } from "./shaders";

function FloRig({ state, quality }: { state: FloState; quality: QualityTier }) {
  const rootRef = useRef<THREE.Group | null>(null);
  const ring1Ref = useRef<THREE.Mesh | null>(null);
  const ring2Ref = useRef<THREE.Mesh | null>(null);
  const leftEyeRef = useRef<THREE.Mesh | null>(null);
  const rightEyeRef = useRef<THREE.Mesh | null>(null);

  const coreMat = useMemo(() => createFloCoreMaterial("#6D28D9", "#C4B5FD"), []);

  useEffect(() => {
    const rimHex =
      state === "celebrating"
        ? "#6EE7B7"
        : state === "pointing"
          ? "#7DD3FC"
          : "#C4B5FD";
    const innerHex = state === "celebrating" ? "#059669" : "#6D28D9";
    coreMat.uniforms.uInnerColor.value.set(innerHex);
    coreMat.uniforms.uRimColor.value.set(rimHex);
  }, [coreMat, state]);

  useEffect(() => () => coreMat.dispose(), [coreMat]);

  useFrame(({ clock, pointer }) => {
    const t = clock.getElapsedTime();
    if (!rootRef.current) return;

    const bobSpeed = state === "celebrating" ? 4.2 : 2.1;
    const bobAmp = state === "celebrating" ? 0.14 : 0.08;
    rootRef.current.position.y = Math.sin(t * bobSpeed) * bobAmp;

    const targetRotY =
      state === "pointing"
        ? 0.35 + Math.sin(t * 2) * 0.08
        : state === "curious"
          ? pointer.x * 0.38
          : pointer.x * 0.22;
    const targetRotX = state === "curious" ? -pointer.y * 0.25 + 0.08 : -pointer.y * 0.15;

    rootRef.current.rotation.y += (targetRotY - rootRef.current.rotation.y) * 0.08;
    rootRef.current.rotation.x += (targetRotX - rootRef.current.rotation.x) * 0.08;

    if (ring1Ref.current) {
      ring1Ref.current.rotation.z = t * (state === "celebrating" ? 1.5 : 0.65);
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.y = -t * 0.55;
    }

    // Periodic natural blink
    const blinkCycle = t % 4.2;
    const eyeScaleY = blinkCycle > 4.05 ? 0.15 : state === "curious" ? 1.2 : 1.0;
    if (leftEyeRef.current && rightEyeRef.current) {
      leftEyeRef.current.scale.y = eyeScaleY;
      rightEyeRef.current.scale.y = eyeScaleY;
    }
  });

  const segments = quality === "high" ? 32 : 18;

  return (
    <group ref={rootRef}>
      {/* Core Sphere */}
      <mesh material={coreMat}>
        <sphereGeometry args={[0.72, segments, segments]} />
      </mesh>

      {/* Expressive Capsule Eyes */}
      <mesh ref={leftEyeRef} position={[-0.22, 0.08, 0.66]}>
        <capsuleGeometry args={[0.065, 0.1, 4, 10]} />
        <meshBasicMaterial color="#FFFFFF" />
      </mesh>
      <mesh ref={rightEyeRef} position={[0.22, 0.08, 0.66]}>
        <capsuleGeometry args={[0.065, 0.1, 4, 10]} />
        <meshBasicMaterial color="#FFFFFF" />
      </mesh>

      {/* Primary Luminescent Orbital Ribbon */}
      <mesh ref={ring1Ref} rotation={[0.48, 0.25, 0]}>
        <torusGeometry args={[1.05, 0.032, 10, quality === "high" ? 56 : 32]} />
        <meshStandardMaterial
          color={state === "celebrating" ? "#34D399" : "#A78BFA"}
          emissive={state === "celebrating" ? "#10B981" : "#7C3AED"}
          emissiveIntensity={0.85}
        />
      </mesh>

      {/* Secondary Light Orbit */}
      <mesh ref={ring2Ref} rotation={[-0.62, -0.35, 0.3]}>
        <torusGeometry args={[1.22, 0.018, 8, quality === "high" ? 48 : 28]} />
        <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}

export default function FloMascot3D({
  state,
  quality,
  dpr,
  onContextLost,
}: {
  state: FloState;
  quality: QualityTier;
  dpr: [number, number];
  onContextLost?: () => void;
}) {
  return (
    <ViewportCanvas
      quality={quality}
      dpr={dpr}
      cameraPosition={[0, 0, 3.3]}
      fov={38}
      enableBloom={quality === "high"}
      onContextLost={onContextLost}
    >
      <FloRig state={state} quality={quality} />
    </ViewportCanvas>
  );
}
