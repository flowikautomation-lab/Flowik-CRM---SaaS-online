"use client";

import React from "react";
import dynamic from "next/dynamic";
import { Award, BrainCircuit, Kanban, MessageSquare, Sparkles } from "lucide-react";
import type { QualityTier } from "@/lib/onboarding/quality-tier";

const LazySceneOrb = dynamic(() => import("./three/SceneOrb"), { ssr: false });
const LazySceneLeadOrbit = dynamic(() => import("./three/SceneLeadOrbit"), { ssr: false });
const LazySceneFunnel = dynamic(() => import("./three/SceneFunnel"), { ssr: false });
const LazySceneChatBubbles = dynamic(() => import("./three/SceneChatBubbles"), { ssr: false });
const LazySceneCelebration = dynamic(() => import("./three/SceneCelebration"), { ssr: false });

export type StageSceneName = "orb" | "leadOrbit" | "funnel" | "chatBubbles" | "celebration";

function SceneFallback2D({ scene }: { scene: StageSceneName }) {
  return (
    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-violet-500/15 via-[#141419] to-sky-500/10">
      <div className="w-16 h-16 rounded-2xl border border-white/15 bg-white/5 flex items-center justify-center">
        {scene === "orb" && <BrainCircuit className="w-8 h-8 text-violet-300" />}
        {scene === "leadOrbit" && <Sparkles className="w-8 h-8 text-sky-300" />}
        {scene === "funnel" && <Kanban className="w-8 h-8 text-violet-300" />}
        {scene === "chatBubbles" && <MessageSquare className="w-8 h-8 text-emerald-300" />}
        {scene === "celebration" && <Award className="w-8 h-8 text-emerald-300" />}
      </div>
    </div>
  );
}

/**
 * Fixed-height zero-CLS container that mounts 2D fallback immediately and
 * dynamically hydrates WebGL 3D scenes only on `medium` / `high` tiers after paint.
 */
export function StageSceneSlot({
  scene,
  quality,
  is3dReady,
  dpr,
  a11yLabel,
  onContextLost,
  sourceCount = 1,
  questionCount = 3,
  stageColors = ["#8B5CF6", "#6366F1", "#38BDF8", "#10B981"],
  leadTemp = "warm",
}: {
  scene: StageSceneName;
  quality: QualityTier;
  is3dReady: boolean;
  dpr: [number, number];
  a11yLabel: string;
  onContextLost?: () => void;
  sourceCount?: number;
  questionCount?: number;
  stageColors?: string[];
  leadTemp?: "hot" | "warm" | "cold";
}) {
  const shouldRender3D = is3dReady && quality !== "low";

  return (
    <div
      role="img"
      aria-label={a11yLabel}
      className="relative h-36 sm:h-44 w-full rounded-2xl border border-white/10 bg-[#0B0B10] overflow-hidden"
    >
      {!shouldRender3D ? (
        <SceneFallback2D scene={scene} />
      ) : (
        <>
          {scene === "orb" && (
            <LazySceneOrb
              sourceCount={sourceCount}
              quality={quality}
              dpr={dpr}
              onContextLost={onContextLost}
            />
          )}
          {scene === "leadOrbit" && (
            <LazySceneLeadOrbit
              questionCount={questionCount}
              quality={quality}
              dpr={dpr}
              onContextLost={onContextLost}
            />
          )}
          {scene === "funnel" && (
            <LazySceneFunnel
              stageColors={stageColors}
              quality={quality}
              dpr={dpr}
              onContextLost={onContextLost}
            />
          )}
          {scene === "chatBubbles" && (
            <LazySceneChatBubbles
              leadTemp={leadTemp}
              quality={quality}
              dpr={dpr}
              onContextLost={onContextLost}
            />
          )}
          {scene === "celebration" && (
            <LazySceneCelebration
              quality={quality}
              dpr={dpr}
              onContextLost={onContextLost}
            />
          )}
        </>
      )}
    </div>
  );
}
