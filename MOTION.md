# FLOWIK CRM — Documentação de Movimento do Onboarding (`MOTION.md`)

> **Direção de movimento:** produto financeiro sóbrio (alinhado ao tema escuro em `TOKENS.md` / `Inter Tight`).
> **Princípios:** cada animação responde *"onde estou?"*, *"o que mudou?"* ou *"deu certo?"*. Zero rotações, zero brilhos neon, zero gradientes roxo/rosa, zero partículas, zero shaders, zero 3D e zero confete no fluxo ativo. Todas as transições são interruptíveis e nunca bloqueiam cliques.

---

## 1. Tokens Centralizados (`src/lib/motion.ts` / `lib/motion.ts`)

| Categoria | Token | Valor | Uso |
|---|---|---|---|
| Duração | `MOTION_DURATIONS.instant` | `0.12s` | Hover, tap, foco de campo, fadeOut rápido |
| Duração | `MOTION_DURATIONS.fast` | `0.2s` | Saída de etapa, exit de item de lista, crossfade skeleton → conteúdo |
| Duração | `MOTION_DURATIONS.normal` | `0.35s` | Entrada de etapa, `fadeUp`, desenho de `AnimatedCheck` |
| Duração | `MOTION_DURATIONS.slow` | `0.6s` | `CountUp` numérico, bounce de 3 pontos (digitando) |
| Duração | `MOTION_DURATIONS.reduced` | `0.15s` | Fallback de opacidade em `prefers-reduced-motion` |
| Duração | `MOTION_DURATIONS.errorShake` | `0.25s` | Shake horizontal de erro (`±4px`) |
| Duração | `MOTION_DURATIONS.completionSequenceMax` | `1.2s` | Teto total da sequência única "No ar" (Etapa 7) |
| Duração | `MOTION_DURATIONS.pulseLoop` | `2.4s` | Pulso sutil do nó atual na linha do tempo |
| Duração | `MOTION_DURATIONS.scanLoop` | `2.0s` | Varredura simples do QR code (sem brilho) |
| Duração | `MOTION_DURATIONS.shimmerLoop` | `1.4s` | Shimmer dos skeletons `.crm-theme .crm-skeleton` |
| Easing | `MOTION_EASINGS.standard` | `[0.22, 1, 0.36, 1]` | Padrão para entradas/transições de estado |
| Easing | `MOTION_EASINGS.enter` | `[0, 0, 0.2, 1]` | Elementos entrando |
| Easing | `MOTION_EASINGS.exit` | `[0.4, 0, 1, 1]` | Elementos saindo |
| Spring | `MOTION_SPRINGS.light` | `stiffness: 380, damping: 32` | `layoutId`, `popIn`, `Reorder.Item` |
| Spring | `MOTION_SPRINGS.smooth` | `stiffness: 220, damping: 28` | `ProgressTrack`, trilho SVG do stepper |
| Distância | `offsetSm` / `offsetMd` / `offsetLg` | `12px` / `18px` / `24px` | Deslocamento linear de entrada (sem rotação) |
| Escala | `scaleFrom` / `tapScale` / `dragScale` / `pulseScale` | `0.98` / `0.98` / `1.02` / `1.06` | Microinterações de escala |
| Stagger | `staggerDelay` / `maxStaggerItems` | `0.05s` / `8` | Atraso escalonado limitado a 8 itens |

---

## 2. Tabela Completa de Animações

| Elemento | Gatilho | Duração | Easing / Spring | Propriedade animada | Fallback (`prefers-reduced-motion`) |
|---|---|---|---|---|---|
| Shell (`OnboardingShell`) | Montagem inicial da rota `/onboarding` | `0.35s` | `enter [0, 0, 0.2, 1]` | `opacity`, `transform (y: 16 → 0)` | `opacity` (`0.15s`), sem deslocamento |
| Palco (`StepTransition`) | Troca de etapa (avançar / voltar) | Entrada `0.35s` / Saída `0.2s` | `standard` / `exit` | `opacity`, `transform (x: ±20px)` | `opacity` (`0.15s`), sem `x` |
| Etapa em saída (`EnteringStepFrame`) | Durante `AnimatePresence mode="wait"` | `0.2s` | `exit` | `inert`, `aria-hidden`, `pointer-events: none` | Igual (`inert` impede tabulação fantasma) |
| Trilho vertical (`AnimatedStepper`) | Avanço ou conclusão de etapa | Spring contínuo | `smooth (220/28)` | SVG `pathLength` (`0 → 1`) | `opacity`/comprimento em `0.15s` |
| Destaque etapa atual (`AnimatedStepper`) | Mudança de `currentStepKey` | Spring | `light (380/32)` | `layoutId` (`transform`) | Corte suave em `0.15s` |
| Nó atual (`AnimatedStepper`) | Loop ativo enquanto etapa é atual | `2.4s` (infinito) | `easeInOut` | `transform (scale: 1 → 1.06 → 1)` | Estático (`scale: 1`); pausa em aba oculta |
| Check (`AnimatedCheck`) | Etapa/campo/upload/checklist concluído | `0.35s` | `standard` | SVG `pathLength` (`0 → 1`), `opacity` | `opacity` (`0.15s`), `pathLength: 1` |
| Barra de progresso (`ProgressTrack`) | Atualização de XP, vagas, fontes ou perguntas | Spring | `smooth (220/28)` | `transform (scaleX` / `scaleY)` | Transição linear `0.15s` |
| Contador numérico (`CountUp`) | Mudança de XP, créditos, vagas ou nota | `0.6s` | `standard` | Texto `tabular-nums` interpolado | Atualização imediata sem interpolação |
| Troca de status (`StatusSwap`) | Mudança de estado (QR, dica, base IA) | `0.2s` | `fadeIn` + `popIn (light)` | `opacity`, `transform (scale: 0.98 → 1)` | `opacity` (`0.15s`) |
| Blocos da etapa (`StepBlockStagger` / `StepBlockItem`) | Montagem de cada etapa | `0.35s` (`+0.05s`, máx. 8) | `standard` | `opacity`, `transform (y: 12 → 0)` | `opacity` (`0.15s`), delay `0` |
| Campos (`AnimatedField`) | Foco / desfoque | `0.12s` | `standard` | `borderColor`, halo `boxShadow` por token | `borderColor` (`0.15s`), sem halo |
| Erro de validação (`errorShake`) | Submissão inválida ou limite atingido | `0.25s` | `standard` | `transform (x: 0, -4, 4, -3, 3, 0)` | Sem shake; alerta apenas com `fadeIn` (`0.15s`) |
| Varredura QR (`StepWhatsapp`) | Sessão aguardando leitura (`!== WORKING`) | `2.0s` (reverse, infinito) | `linear` | `transform (y: -62 → 62)` (sem brilho) | Desativada; pausa quando `document.hidden` |
| Lista de arquivos / convites (`ListReveal`, `StepKnowledge`, `StepTeam`) | Inserção / remoção | Entrada `0.35s` / Saída `0.2s` | `standard` / `exit` | `opacity`, `transform (y)`, `height → 0` | `opacity` (`0.15s`) |
| Funil (`StepFunnel` `Reorder.Item`) | Arrastar e soltar estágios | Spring | `light (380/32)` | `scale: 1.02`, `backgroundColor: #272835` | Drag desativado; botões `Subir`/`Descer` ativos |
| Simulador de chat (`StepSandbox`) | Nova mensagem enviada/recebida | `0.35s` | `enter` | `opacity`, `transform (y: 16 → 0)` | `opacity` (`0.15s`) |
| Indicador digitando (`StepSandbox`) | `loading === true` | `0.6s` (delay `0.12s`, infinito) | `easeInOut` | `transform (y: 0 → -4 → 0)` | Estático; pausa quando `document.hidden` |
| Nota do lead (`StepSandbox`) | Resposta da IA com `scoreData` | Spring + `0.6s` | `light (380/32)` + `standard` | `opacity`, `scale: 0.98 → 1`, `CountUp` | `opacity` (`0.15s`), valor imediato |
| Botões (`XPBar`, etapas) | Hover / tap | `0.12s` | `standard` | `transform (y: -1)` / `scale: 0.98` | Sem movimento de hover/tap |
| Conclusão "No ar" (`StepLaunch`) | `founderUnlocked === true` | `≤ 1.10s` (teto `1.2s`) | `standard` | Trilho → check → título `fadeUp` → resumo stagger → CTA `/dashboard` | Todos os blocos em `opacity` (`0.15s`), delay `0` |
| Skeleton (`OnboardingSkeleton`) | Carregamento / `loading.tsx` | Shimmer `1.4s` / Crossfade `0.2s` | `linear` / `enter` | `background-position` / `opacity` | Shimmer desligado (`#1A1B25`); crossfade `0.15s` |
| Toast de conquista (`BadgeToast`) | Servidor retorna XP / conquista | `0.2s`–`0.35s` | `light (380/32)` | `opacity`, `scale: 0.98 → 1` | `opacity` (`0.15s`) |

---

## 3. Acessibilidade e Desempenho

- **`prefers-reduced-motion` + preferência manual (`flowik_reduce_motion`)**: gerenciados por `useMotionPreferences()` e `<OnboardingMotionProvider>`, trocando deslocamentos por `opacity` em `0.15s` e desligando loops infinitos.
- **Pausa automática em aba oculta**: `useTabVisibility()` escuta `visibilitychange` e define `shouldPauseLoops = shouldReduceMotion || !isTabVisible`.
- **Gerenciamento de foco e `aria-live`**:
  - No primeiro carregamento, o foco não é roubado para preservar o skip-link (`Pular para o conteúdo da etapa`).
  - Em cada troca de etapa, `<EnteringStepFrame>` move o foco via `requestAnimationFrame` para o `<h2>` da etapa e `data-testid="onboarding-live-region"` anuncia `"Etapa X de Y: <Título>"` (`aria-live="polite"`).
  - Durante `AnimatePresence mode="wait"`, a etapa saindo recebe `inert` e `aria-hidden="true"` para não prender elementos na ordem de tabulação (`Tab`).
- **Bundle leve**: `<LazyMotion>` seleciona `domAnimation` sob movimento reduzido e `domMax` quando recursos de `layoutId`/`Reorder` estão ativos, usando exclusivamente componentes `m.*`. O código de movimento do onboarding fica bem abaixo do orçamento de **30 KB gzip** (verificado automaticamente em `tests/onboarding-motion-phase4.test.ts`).
- **CLS `< 0.05`**: skeletons e caixas de conteúdo reservam altura mínima (`min-h-[320px]`, `min-h-[180px]`, `w-36 h-36`) e o progresso anima apenas `transform` (`scaleX` / `scaleY`) em vez de `width`/`height`.

---

## 4. Página de Revisão (`/dev/onboarding-motion`)

- **Acesso estrito**: retorna `notFound()` fora de `NODE_ENV === "development"` e exige autenticação com papel `owner`, `admin` ou `is_super_admin` (403 `MotionReviewDenied` para outros perfis).
- Contém cards interativos isolados para cada primitivo das Fases 1–3, botão **"Reproduzir novamente"** global/por card e toggle **"Reduzir movimento"** em tempo real.
