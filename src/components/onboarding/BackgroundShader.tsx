"use client";

import React, { useEffect, useRef, useState } from "react";
import type { QualityTier } from "@/lib/onboarding/quality-tier";

const VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 v_uv;
  uniform float u_time;
  uniform vec2 u_mouse;
  uniform vec3 u_color1;
  uniform vec3 u_color2;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.02 + vec2(17.3, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = v_uv;
    vec2 parallax = (u_mouse - 0.5) * 0.08;
    vec2 p = (uv + parallax) * 2.4;

    float q = fbm(p + vec2(u_time * 0.04, -u_time * 0.03));
    float r = fbm(p + q * 1.4 + vec2(-u_time * 0.03, u_time * 0.025));

    vec3 baseDark = vec3(0.0235, 0.0235, 0.0353);
    float glow1 = smoothstep(0.28, 0.88, q) * 0.24;
    float glow2 = smoothstep(0.35, 0.92, r) * 0.18;

    float vignette = 1.0 - smoothstep(0.35, 1.15, distance(uv, vec2(0.5, 0.42)));
    vec3 col = baseDark + (u_color1 * glow1 + u_color2 * glow2) * (0.45 + 0.55 * vignette);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function BackgroundShader({
  primaryColor,
  secondaryColor,
  reduceMotion,
  quality = "high",
}: {
  primaryColor: [number, number, number];
  secondaryColor: [number, number, number];
  reduceMotion: boolean;
  quality?: QualityTier;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const effectiveDisableWebgl = reduceMotion || quality === "low";

  const targetColorsRef = useRef({ primary: primaryColor, secondary: secondaryColor });
  targetColorsRef.current = { primary: primaryColor, secondary: secondaryColor };

  const mouseRef = useRef<[number, number]>([0.5, 0.4]);

  useEffect(() => {
    if (effectiveDisableWebgl) return;
    const onMove = (e: PointerEvent) => {
      mouseRef.current = [
        e.clientX / Math.max(1, window.innerWidth),
        1 - e.clientY / Math.max(1, window.innerHeight),
      ];
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [effectiveDisableWebgl]);

  useEffect(() => {
    if (effectiveDisableWebgl) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      powerPreference: "low-power",
    });

    if (!gl) {
      setWebglFailed(true);
      return;
    }

    const compileShader = (type: number, source: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setWebglFailed(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      setWebglFailed(true);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setWebglFailed(true);
      return;
    }

    gl.useProgram(program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(program, "u_time");
    const uMouse = gl.getUniformLocation(program, "u_mouse");
    const uColor1 = gl.getUniformLocation(program, "u_color1");
    const uColor2 = gl.getUniformLocation(program, "u_color2");

    const curC1: [number, number, number] = [...targetColorsRef.current.primary];
    const curC2: [number, number, number] = [...targetColorsRef.current.secondary];
    const curMouse: [number, number] = [0.5, 0.4];

    const resize = () => {
      const maxDpr = quality === "medium" ? 1.0 : 1.5;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);

    let raf = 0;
    const started = performance.now();

    const render = (now: number) => {
      if (!document.hidden) {
        for (let i = 0; i < 3; i++) {
          curC1[i] += (targetColorsRef.current.primary[i] - curC1[i]) * 0.05;
          curC2[i] += (targetColorsRef.current.secondary[i] - curC2[i]) * 0.05;
        }
        curMouse[0] += (mouseRef.current[0] - curMouse[0]) * 0.06;
        curMouse[1] += (mouseRef.current[1] - curMouse[1]) * 0.06;

        gl.uniform1f(uTime, (now - started) / 1000);
        gl.uniform2f(uMouse, curMouse[0], curMouse[1]);
        gl.uniform3f(uColor1, curC1[0], curC1[1], curC1[2]);
        gl.uniform3f(uColor2, curC2[0], curC2[1], curC2[2]);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buf);
    };
  }, [effectiveDisableWebgl, quality]);

  const toRgb = (c: [number, number, number]) =>
    `rgba(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}, 0.22)`;

  if (effectiveDisableWebgl || webglFailed) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-0 transition-colors duration-700"
        style={{
          background: `radial-gradient(ellipse 75% 55% at 50% 15%, ${toRgb(primaryColor)}, transparent 70%), radial-gradient(ellipse 60% 50% at 85% 80%, ${toRgb(secondaryColor)}, transparent 75%), #060609`,
        }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
    />
  );
}
