"use client";

import * as THREE from "three";

const ORB_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uDisplacement;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    float wave = sin(position.x * 3.2 + uTime * 1.6) * cos(position.y * 3.1 - uTime * 1.3) * sin(position.z * 3.0 + uTime * 1.1);
    vec3 displaced = position + normal * (wave * uDisplacement);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewPosition = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ORB_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uGlow;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vUv;

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);
    float fresnel = pow(1.0 - max(0.0, dot(normal, viewDir)), 2.2);
    float band = 0.5 + 0.5 * sin(vUv.y * 6.2831 + uTime * 1.5);
    vec3 base = mix(uColorA, uColorB, band * 0.65);
    vec3 finalCol = mix(base, uColorB * 1.35, fresnel) + fresnel * uGlow * 0.45;
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export function createPlasmaOrbMaterial(params: {
  colorA: string;
  colorB: string;
  displacement?: number;
  glow?: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDisplacement: { value: params.displacement ?? 0.04 },
      uColorA: { value: new THREE.Color(params.colorA) },
      uColorB: { value: new THREE.Color(params.colorB) },
      uGlow: { value: params.glow ?? 1.0 },
    },
    vertexShader: ORB_VERTEX,
    fragmentShader: ORB_FRAGMENT,
  });
}

const FRESNEL_CORE_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRESNEL_CORE_FRAGMENT = /* glsl */ `
  uniform vec3 uInnerColor;
  uniform vec3 uRimColor;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float rim = pow(1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewDir))), 2.0);
    vec3 color = mix(uInnerColor, uRimColor, rim);
    gl_FragColor = vec4(color, 1.0);
  }
`;

export function createFloCoreMaterial(innerColor: string, rimColor: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uInnerColor: { value: new THREE.Color(innerColor) },
      uRimColor: { value: new THREE.Color(rimColor) },
    },
    vertexShader: FRESNEL_CORE_VERTEX,
    fragmentShader: FRESNEL_CORE_FRAGMENT,
  });
}
