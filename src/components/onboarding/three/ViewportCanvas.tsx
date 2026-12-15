"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import type { QualityTier } from "@/lib/onboarding/quality-tier";

/**
 * Drives `frameloop="demand"` at target FPS (60fps High / 30fps Medium) ONLY while
 * the browser tab is active AND the canvas intersects the viewport. Zero GPU work when hidden.
 */
function DemandFrameDriver({
  targetFps,
  isVisible,
}: {
  targetFps: number;
  isVisible: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    if (!isVisible) return;

    let rafId = 0;
    let lastTick = 0;
    const minIntervalMs = 1000 / Math.max(15, targetFps);

    const loop = (now: number) => {
      if (!document.hidden && now - lastTick >= minIntervalMs) {
        lastTick = now;
        invalidate();
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [invalidate, isVisible, targetFps]);

  return null;
}

export function ViewportCanvas({
  quality,
  dpr,
  cameraPosition = [0, 0.2, 4.2],
  fov = 40,
  enableBloom = true,
  onContextLost,
  children,
}: {
  quality: QualityTier;
  dpr: [number, number];
  cameraPosition?: [number, number, number];
  fov?: number;
  enableBloom?: boolean;
  onContextLost?: () => void;
  children: React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => {
        setInView(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="w-full h-full">
      <Canvas
        frameloop="demand"
        dpr={dpr}
        camera={{ position: cameraPosition, fov }}
        gl={{
          antialias: quality === "high",
          powerPreference: "high-performance",
          alpha: true,
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener(
            "webglcontextlost",
            (event) => {
              event.preventDefault();
              onContextLost?.();
            },
            { once: true }
          );
        }}
      >
        <DemandFrameDriver targetFps={quality === "high" ? 60 : 30} isVisible={inView} />
        <ambientLight intensity={0.65} />
        <directionalLight position={[3, 4, 4]} intensity={1.35} color="#E9D5FF" />
        <pointLight position={[-3, -2, 2]} intensity={0.9} color="#38BDF8" />
        <Suspense fallback={null}>
          {children}
          {quality === "high" && enableBloom && (
            <EffectComposer multisampling={0}>
              <Bloom mipmapBlur luminanceThreshold={0.55} intensity={0.42} />
            </EffectComposer>
          )}
        </Suspense>
      </Canvas>
    </div>
  );
}
