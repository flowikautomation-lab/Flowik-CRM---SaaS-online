# Plano de Redesign Fiel ao Chemicly → FLOWIK CRM (Site + CRM)

> [!IMPORTANT]
> **Nenhum código-fonte do Site ou do CRM foi alterado ainda.** Todos os tokens e inventário de telas extraídos das suas capturas foram salvos em `design-figma/chemicly/` (`DESIGN_TOKENS.json` e `SCREEN_INVENTORY.md`). A implementação começará somente após sua aprovação deste plano e das decisões abaixo.

---

## 1. Diretriz Visual (Fidelidade ao Chemicly UI Kit)

O redesign aplicará fielmente a linguagem visual das 12 telas do **Chemicly** preservando 100% da arquitetura funcional do **FLOWIK CRM** (Next.js App Router, dicionários `pt-BR` / `en` / `es`, catálogo de planos `/api/plans` + Stripe Checkout, Supabase Auth Google OAuth e workspace `/crm`):

- **Atmosfera Obsidian (`#060609`):** fundo profundo com feixe de luz diagonal suave no canto superior esquerdo (`spotlight-beam`) e malha pontilhada sutil (`starfield-dots`) nas áreas de destaque.
- **Superfícies & Bordas:** cards em `#0E0E13` com bordas finas `rgba(255,255,255,0.08)` (`border-white/[0.08]`) e cantos `rounded-2xl` (cards) / `rounded-lg` (botões).
- **CTAs de Alto Contraste:** botões primários em **branco puro (`#FFFFFF`) com texto `#09090B`** e seta discreta; botões secundários em `rgba(255,255,255,0.05)` com borda sutil.
- **Tipografia Limpa:** `Plus Jakarta Sans` + `Inter` com `tracking-[-0.03em]` nos títulos (removendo o itálico serifado atual para ficar idêntico ao Chemicly).
- **Iluminação de Destaque:** orbe luminoso atrás da janela de preview do Inbox no Hero e **glow inferior radiante** no card do plano **Professional**.

---

## 2. Mapeamento Seção por Seção da Home (`/`) — Copywriting FLOWIK CRM

| Ordem | Seção Chemicly (Referência) | Adaptação Fiel para Copywriting do FLOWIK CRM |
|---|---|---|
| **1** | **Navbar Minimalista** | Logo `FLOWIK` à esquerda, 5 links centrais (`Início`, `Funcionalidades`, `Planos`, `Integrações`, `Contato`), seletor de idioma compacto, link `Entrar` e botão branco `Começar Agora →`. |
| **2** | **Hero + Orbe + Inbox 3 Colunas** | • Pill superior: `Apresentando OS Intelligence & Voz IA →`<br>• 4 ícones flutuantes glassmorphism inclinados (WhatsApp, Voz IA, Automação, Analytics)<br>• Título bicolor fiel ao Hero: **`Pare de perseguir leads.`** (acento) + **`Feche negócios com inteligência.`** (branco)<br>• Subtítulo omnichannel (`WhatsApp, Instagram, Messenger, SMS, E-mail e Voz IA em uma única memória`)<br>• Botões: branco `Começar Agora →` + dark `Explorar Plataforma`<br>• **Mockup Interativo de Inbox 3 Colunas** sobre o orbe luminoso: barra lateral de canais (`Inbox Omnichannel`, `WhatsApp`, `Instagram`, `Voz IA`, `Pipeline`), lista de leads com Score IA e tags (`SQL`, `Tier 1`), e painel de conversa com resposta automática da IA. |
| **3** | **Barra de Confiança (`2x4`)** | Grid `2x4` monocromático com o ecossistema conectado do FLOWIK: `Twilio`, `Vapi`, `Resend`, `Meta`, `n8n`, `Supabase`, `Stripe`, `Webhooks API`. |
| **4** | **Bento Grid Assimétrico (6 Cards)** | Título: **`Projetado para elevar sua conversão comercial`**<br>1. **Atendimento Omnichannel com IA** *(50%)*: mini-cartões em leque (WhatsApp, Instagram, Messenger, E-mail)<br>2. **Qualificação & Score em Tempo Real** *(50%)*: seletor interativo de cenários de intenção (substituindo a seção longa atual sem perder a interatividade)<br>3. **Automação de Pipeline & Follow-up** *(65%)*: fluxo animado com barra de progresso (`Capturado → Qualificado → Pipeline → Follow-up`)<br>4. **OS Intelligence & Agentes de Voz** *(35%)*: card compacto com preview da assistente comercial e status do agente<br>5. **Ecossistema & Integrações Nativas** *(45%)*: grade dupla de canais conectados<br>6. **Isolamento Multi-Tenant & RLS** *(55%)*: visual do painel de controle e isolamento por organização no PostgreSQL |
| **5** | **Métricas (`4 Colunas`)** | 4 KPIs de impacto com ícone minimalista acima: `< 5s` Tempo de resposta IA, `6` Canais unificados, `100%` Isolamento RLS por tenant, `24/7` Operação autônoma. |
| **6** | **Planos (`Starter`, `Professional`, `Business`)** | Os 3 planos reais carregados de `/api/plans` (Stripe) no visual exato do Chemicly: cards laterais em `#0E0E13` e card central **Professional** com **glow luminoso na base**, checklist completo, limites do plano e botão branco preenchido. |
| **7** | **Depoimentos & Casos de Uso (Bento)** | Grid assimétrico com relatos de equipes comerciais (Inbound SaaS, Agências, Clínicas/Serviços) + card vertical destacado à direita para demonstração interativa em vídeo/preview da plataforma. |
| **8** | **FAQ 2 Colunas Agrupado** | Coluna esquerda fixa (`Perguntas Frequentes` + subtítulo); coluna direita com perguntas agrupadas por categoria (`Geral`, `Funcionalidades`, `Planos & Segurança`), divisores hairline e acordeão `+`/`-`. |
| **9** | **CTA Final + Footer Minimalista** | Banner central `"Pronto para transformar cada lead em uma oportunidade estruturada?"` + botões branco/dark, seguido pelo footer centralizado estilo Chemicly (4 ícones sociais, links em linha única, logo `FLOWIK`, seletor de idioma e copyright). |

---

## 3. Redesign das Páginas Internas do Site

1. **`/features` (Funcionalidades):**
   - Espelha a tela `Features` do Chemicly: Hero centrado com CTA branco `Ver demonstração` + mockup Inbox 3D inclinado com fade inferior → 4 pilares (`Velocidade IA`, `Omnichannel`, `Multi-Tenant RLS`, `OS Intelligence`) → Bloco 1 com lista de benefícios + tabela dark interativa de Leads & Scores → Bloco 2 com showcase da interface e recursos de Voz IA/Automação → CTA Final + Footer.
2. **`/pricing` (Planos):**
   - Espelha a tela `Pricing` do Chemicly: cabeçalho limpo + os 3 cards de assinatura Stripe (`Starter`, `Professional` com glow inferior, `Business`) + FAQ agrupado em 2 colunas + Footer.
3. **`/login` e `/register` (Auth Split-Screen):**
   - Espelha exatamente a tela `Login` do Chemicly (`50% / 50%`):
     - **Esquerda:** fundo `#060609` com feixe diagonal, marca `FLOWIK`, título e card limpo com autenticação Google OAuth + banner do plano selecionado (quando vier de `/pricing`).
     - **Direita:** painel arredondado com composição atmosférica e recorte do Inbox Omnichannel do FLOWIK CRM.
4. **`/privacy`, `/terms` e `not-found.tsx` (404):**
   - Páginas legais em coluna editorial limpa sobre o fundo `spotlight/starfield` e página `404` fiel ao Chemicly (`404` com `0` grafite escuro + botão branco `← VOLTAR PARA O INÍCIO`).
5. **Páginas extras do kit Chemicly (se aprovadas):**
   - `/integrations`: catálogo pesquisável com sidebar de categorias (`Omnichannel`, `IA & Voz`, `Automação`, `Pagamentos`, `Dados`) + grid 3 colunas.
   - `/contact`: formulário dark de contato/demo comercial conectado + grid `2x4` de ecossistema.

---

## 4. Harmonização do CRM (`CRM - FLOWIK Automation/frontend`)

Para garantir unidade visual entre o **Site (`crm.flowik.com`)** e o **CRM (`/crm`)**:
- Alinhar `CRM - FLOWIK Automation/frontend/src/index.css` e `AppLayout.tsx` aos tokens do Chemicly (`#060609` canvas, `#0E0E13` cards/containers, bordas `white/[0.08]`, botões primários brancos/alto contraste nos diálogos e ações principais e acento sincronizado na sidebar e em `OSIntelligencePage.tsx`).

---

## 5. Fases de Execução (após sua aprovação)

1. **Fase 1 — Design System do Site:** atualizar `src/app/globals.css`, `src/app/layout.tsx`, `FlowikLogo.tsx` e utilitários de atmosfera (`spotlight`, `starfield`, `bento-card`, `glow`).
2. **Fase 2 — Copywriting i18n + Home:** atualizar dicionários (`pt-BR.ts`, `en.ts`, `es.ts`) preservando todas as traduções de onboarding/app/billing e reconstruir `Navbar`, `HeroSection` (com Inbox mockup 3 colunas), `BentoFeaturesSection`, `MetricsSection`, `PricingSection`, `TestimonialsSection`, `FAQSection` e `FooterSection`.
3. **Fase 3 — Páginas do Site:** atualizar `/features`, `/pricing`, `/login`, `/register`, `/privacy`, `/terms`, `not-found.tsx` (e `/integrations`, `/contact` se aprovadas).
4. **Fase 4 — Harmonização do CRM + Builds:** aplicar a paleta sincronizada no frontend do CRM (`/crm`) e rodar verificação (`npm run typecheck`, `npm run build` no Site e `npm run build` no CRM).

---

## Pontos para Sua Aprovação Antes de Editar o Código

1. **Cor de acento principal:** Prefere manter o **Violeta/Roxo fiel ao Chemicly (`#8B5CF6` / `#7C3AED`)** com botões brancos (como nas imagens de referência), ou prefere usar o **Azul Elétrico da FLOWIK (`#246BFF`)** mantendo todo o layout, feixes de luz e botões brancos do Chemicly?
2. **Páginas novas (`/integrations` e `/contact`):** Quer que eu crie também as páginas `/integrations` e `/contact` seguindo as capturas do Chemicly além de redesenhar as páginas existentes (`/`, `/features`, `/pricing`, `/login`, `/register`, `/privacy`, `/terms`, `404`)?
3. **CRM interno (`/crm`):** Confirma aplicar a harmonização de cores/bordas/botões do Chemicly também no interior do CRM nesta mesma entrega?
