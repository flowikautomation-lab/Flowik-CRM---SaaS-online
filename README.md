# FLOWIK CRM

AI-powered SaaS CRM for lead qualification, sales pipeline management, and intelligent revenue automation by **FLOWIK**.

## Architecture Overview

- **Frontend & Application**: Next.js (App Router), TypeScript, Tailwind CSS, Framer Motion, Lucide Icons
- **Backend & Database**: Supabase (PostgreSQL, Row Level Security, Supabase Auth with Google OAuth, Supabase Edge Functions)
- **Billing & Subscriptions**: Stripe Checkout (monthly recurring subscription mode), Stripe Customer Portal, Stripe Webhooks (idempotent)
- **Internationalization**: English (`en`, default), Spanish (`es`), Portuguese Brazil (`pt-BR`)

## Domain Structure

- `crm.flowik.com`: Public marketing landing page, `/pricing`, `/features`, `/privacy`, `/terms`
- `app.flowik.com`: `/login`, `/register`, `/onboarding`, `/dashboard`, `/leads`, `/pipeline`, `/activities`, `/billing`, `/settings`

## Documentation

- [Setup Guide](docs/SETUP.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Testing & QA Guide](docs/TESTING.md)
- Environment Template: `.env.example`

## Local Development

```bash
cp .env.example .env.local
npm install
npm run dev
```

## Verification

```bash
npm test
npm run typecheck
npm run build
```

## Onboarding 3D & Níveis de Qualidade (ALTO / MÉDIO / BAIXO)

O onboarding (`/onboarding`) utiliza carregamento tardio (`next/dynamic` com `ssr: false`) para hidratar o mascote **Flo** (`FloMascot3D`) e as cenas procedurais 3D somente após a pintura inicial da interface.

### Como funciona a detecção automática (`src/lib/onboarding/quality-tier.ts`)

1. **Verificação de ambiente:** `isWebGLSupported()` + `prefers-reduced-motion` + `detect-gpu` (`getGPUTier()`) + `navigator.hardwareConcurrency`.
2. **Nível `high` (ALTO):** Desktop com GPU Tier ≥ 3 e ≥ 6 threads de CPU. Habilita cena 3D procedural, shaders GLSL próprios, background WebGL aurora e pós-processamento leve (`Bloom`), com alvo de 60 fps.
3. **Nível `medium` (MÉDIO):** Mobile intermediário ou GPU Tier 1–2 com ≥ 4 threads. Mantém 3D com contagem reduzida de polígonos, sem pós-processamento, DPR limitado (máx. `1.25` desktop / `1.5` mobile) e alvo de 30 fps.
4. **Nível `low` (BAIXO / Fallback):** Ativado automaticamente quando WebGL não é suportado, quando ocorre perda de contexto (`webglcontextlost`), quando `prefers-reduced-motion` está ligado ou quando o usuário ativa **Reduzir animações**. Renderiza apenas gradiente CSS e ilustrações 2D leves em SVG/Lucide (zero chunk WebGL).

### Como ajustar manualmente

- **Pela interface:** Seletor **Qualidade 3D** na barra superior de `/onboarding` ou em **Configurações (`/settings`) > Preferências visuais e desempenho** (salvo em `localStorage` sob `flowik_quality_tier` e `flowik_reduce_motion`).
- **Por código:** Ajuste os limiares na função pura `resolveQualityTier` e os limites de resolução em `computeSafeDpr` dentro de [quality-tier.ts](src/lib/onboarding/quality-tier.ts). Os ativos e suas licenças estão catalogados em [ASSETS.md](ASSETS.md).
