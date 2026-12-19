# Ativos Visuais, 3D, Shaders e Áudio — FLOWIK CRM

Todos os elementos 3D, shaders e efeitos sonoros do onboarding gamificado da FLOWIK foram criados de forma **100% procedural e original em tempo de execução**, sem modelos `.glb`/`.gltf` proprietários ou copiados e mantendo **0 KB** de arquivos externos de malha (abaixo do limite de 1,5 MB).

## 1. Ativos Procedurais e Shaders Autorais

| Ativo | Arquivo | Origem / Técnica | Licença | Orçamento / Peso |
|---|---|---|---|---|
| **FloMascot3D** (Mascote Flo) | `src/components/onboarding/three/FloMascot3D.tsx` | Geometria procedural Three.js (esfera, cápsulas, torus) + Shader Fresnel próprio | Proprietário autoral FLOWIK (100% original) | 0 KB de modelo externo |
| **SceneOrb** (Orbe de Conhecimento) | `src/components/onboarding/three/SceneOrb.tsx` | Esfera displacement GLSL + plaquetas procedurais em órbita | Proprietário autoral FLOWIK | 0 KB |
| **SceneLeadOrbit** (Cartão CRM 3D) | `src/components/onboarding/three/SceneLeadOrbit.tsx` | `RoundedBox` + esferas de qualificação | Proprietário autoral FLOWIK | 0 KB |
| **SceneFunnel** (Funil 3D) | `src/components/onboarding/three/SceneFunnel.tsx` | Blocos chanfrados procedurais empilhados conforme etapas do workspace | Proprietário autoral FLOWIK | 0 KB |
| **SceneChatBubbles** (Simulador) | `src/components/onboarding/three/SceneChatBubbles.tsx` | Balões chanfrados reativos ao score do lead | Proprietário autoral FLOWIK | 0 KB |
| **SceneCelebration** (Selo Fundador) | `src/components/onboarding/three/SceneCelebration.tsx` | Octaedro cristalino + `THREE.Points` (fogos de partículas) | Proprietário autoral FLOWIK | 0 KB |
| **BackgroundShader** | `src/components/onboarding/BackgroundShader.tsx` | GLSL FBM Aurora WebGL com interpolação cromática por etapa | Proprietário autoral FLOWIK | 0 KB |
| **Micro-sons (sound-fx)** | `src/components/onboarding/sound-fx.ts` | Síntese senoidal via Web Audio API (desligada por padrão) | Proprietário autoral FLOWIK | 0 KB |

## 2. Bibliotecas Open-Source Utilizadas

| Pacote | Versão / Papel | Licença |
|---|---|---|
| `three` & `@types/three` | Motor WebGL 3D | MIT |
| `@react-three/fiber` | Renderer declarativo React 19 para Three.js | MIT |
| `@react-three/drei` | Primitiva `RoundedBox` | MIT |
| `@react-three/postprocessing` / `postprocessing` | Efeito leve de `Bloom` no nível `high` | MIT |
| `detect-gpu` | Classificação automática de GPU em cliente | MIT |
| `framer-motion` | Animações de interface, timeline e micro-interações 2D | MIT |
| `lucide-react` | Ícones de fallback 2D e UI | ISC |

> Caso modelos `.glb` externos (por exemplo CC0 da Quaternius ou Kenney) sejam adicionados futuramente, devem ser comprimidos com Draco/KTX2 (< 1,5 MB totais), salvos em `public/models/` e registrados nesta tabela com URL de origem e comprovação CC0 antes do merge.

## 3. Referência de Design System (CRM)

| Origem | Licença | Uso / Adaptação |
|---|---|---|
| **Fintech Dashboard UI Kit** (Figma Community, `kI8L58Va0ikbMIaGGhXp2E`) | CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) | Referência de tipografia (`Inter Tight`), grade, espaçamentos, raios e componentes do CRM. **Alterações feitas:** conversão integral da paleta clara para tema escuro (`#0D0D12`), remoção de tons roxos/decorativos, adaptação de textos/dados reais para PT-BR/EN/ES e ajustes de contraste WCAG AA. |
| **Inter Tight** (Google Fonts) | SIL Open Font License 1.1 | Tipografia principal do CRM (`400`, `500`, `600`, `700`). |
