# FLOWIK CRM — Visual Fidelity Checklist (`FIDELITY.md`)

> **Reference Source:** Local captures in `Design CRM/*.jpg` (*Fintech Dashboard UI Kit*) — used directly as the primary visual source of truth instead of Figma MCP per user direction.
> **Official Brand Mark:** `public/flowik-mark.svg` and `CRM - FLOWIK Automation/frontend/public/flowik-mark.svg` updated in Phase 4 from the user's official uploaded Flowik mark (flat two-blade `#F8F9FB` SVG, `viewBox="0 0 44 26"`, zero box/border/gradient).

---

## Tolerances
- **Horizontal/vertical alignment:** ≤ `2px` deviation from target rail/header axis.
- **Spacing & padding:** ≤ `4px` on section rhythm (`12px`, `16px`, `20px`, `24px`, `28px`).
- **Radii:** Exact match (`8px` controls, `10px` nav pills, `12px` support card/popovers, `16px` primary cards, `9999px` circular toggles/avatars/badges).
- **Contrast (WCAG AA):** ≥ `4.5:1` for normal text on both dark surfaces (`#0D0D12` / `#14161F`) and inverse light sidebar elements (`#FFFFFF`).
- **CLS:** `< 0.05` (geometric skeletons match final DOM boxes).

---

## Phase 1: Shell & Global Header

### Sidebar Rail (`AppLayout.tsx` & `AppShell.tsx`)
- [x] Expanded width `240px`, collapsed width `72px` (`--crm-sidebar` `#090A0F`).
- [x] Borderless SVG logo (`flowik-mark.svg`), zero box/border around mark, two-line lockup (`Flowik` `15px/18px Semibold` + `CRM` `12px/16px Regular`).
- [x] Collapsed state renders ONLY the centered SVG mark.
- [x] Circular inverse-light collapse button (`28×28px`, `#FFFFFF` fill, `#0D0D12` chevron) anchored directly on the sidebar right border (`-right-3.5 top-[22px]`).
- [x] Section labels use Inter Tight (`11px/16px Medium`, `tracking-[0.04em]`, `--crm-text-subtle`), zero monospace.
- [x] Exact navigation groups:
  - `PRINCIPAL`: Dashboard, Inbox, Contatos, Agenda
  - `OPERAÇÃO`: Assistente, Agentes
  - `OUTROS`: Conexões, Integrações, Produtos, Relatórios, Consumo, Configurações
  - Staff Flowik only: `ADMINISTRAÇÃO`: Administração
- [x] Active nav item uses inverse-light pill (`#FFFFFF` bg, `#0D0D12` text & icon, `10px` radius, `36px` height so all 12 items fit above the fold at `1440×900`).
- [x] Plan card completely removed from sidebar.
- [x] Inverse-light `"Precisa de ajuda?"` card (`#FFFFFF` bg, `#0D0D12` title, `Headphones` icon, `X` dismiss button persisted per user, `"Falar com o suporte"` button).
- [x] User footer row: `36×36px` circular avatar (photo or initials), name, email, and `28×28px` circular inverse-light `>` button.
- [x] Clicking user row opens popover menu (`role="menu"`) with `Meu perfil` (`/usuario`), `Configurações`, and `Sair`; closes on Escape and outside click.
- [x] Collapsed sidebar shows icon-only links with tooltips (`title`/`aria-label`).
- [x] Mobile (`< 1024px`) uses responsive drawer with identical structure.

### Header & Removals
- [x] `PageHeader` uses `Heading 4` (`24px/31px Semibold`) + neutral subtitle (`14px/20px Regular`).
- [x] Dashboard greeting (`"Bem-vindo de volta..."`) removed; replaced with `"Visão geral do atendimento e do funil"`.
- [x] Right utility icons match Figma: Search + Bell icon buttons (`36×36px` circular hit target) wired to quick route search modal & notifications popover.
- [x] `Campanhas` and `Ligações` pages, routes, menu items, and `api:channels:sms` / `api:channels:voice` removed; `/campanhas` and `/chamadas` redirect to `/dashboard`.
- [x] `"Omnichannel"` label on Dashboard replaced with `"WhatsApp"`.

### Section 1 ("Cara de IA") Audit — Phase 1 Scope
- [x] Zero monospace UI labels in Shell, BrandLogo, PageHeader, and App loader screens.
- [x] Zero nested cards/boxes inside the sidebar (removed Workspace/Plan inner cards).
- [x] Zero bordered tile wrapper around Flowik logo.
- [x] Zero dashed border on `EmptyStateCard`.
- [x] Zero purple/violet accents, gradients, glows, or `Sparkles` icons.
- [x] Reduced-motion safe geometric skeletons (`ShellSkeleton`, `PageSkeleton`) replace centered spinners / mono loaders.

---

## Phase 2: Dashboard (`DashboardPage.tsx` & `DashboardWidgets.tsx`)

### Header & Toolbar (`Design CRM/deashbord.jpg`)
- [x] Title `"Dashboard"` (`Heading 4` `24px/31px Semibold`) + neutral subtitle `"Visão geral do atendimento e do funil"`.
- [x] Right utility icons: Search + Bell icon buttons wired via `ShellHeaderContext`.
- [x] Period `SegmentedControl`: `90D`, `30D`, `7D`, `24H` (left).
- [x] Interactive date range selector (`Calendar` icon + PT-BR range label, popover com `date` inputs + `Aplicar`/`Redefinir`) + botão `Filtrar` (etapa do funil + qualificação) à direita.

### Row 1 — 3 Equal Cards (`lg:grid-cols-3 gap-5`)
- [x] **Pipeline estimado** (vs `My Balance`): KPI `32px/40px Semibold tabular-nums`, variação real do período ou contagem de oportunidades, 2 botões iguais (`Abrir funil` contrast + `Abrir inbox` secondary). Sem legenda `"BRL · Real brasileiro"`.
- [x] **Atendimento** (vs `My Cards`): abas `Hoje` e `Pendentes`, layout plano direto no card (**zero card aninhado**, zero `"RESUMO DO DIA"`, zero `"Tempo real"`), 2 métricas `28px/34px` + linha inferior com divisor hairline.
- [x] **Qualificação de leads** (vs `Spending Summary`): medidor semicircular SVG de **28 barras radiais arredondadas** (`Quente` verde, `Morno` âmbar, `Frio` cinza), total centralizado, legenda de 3 pontos. **Zero alerta azul com ícone `"i"`, zero `"Omnichannel"`.**

### Row 2 — Chart + List (`lg:grid-cols-12 gap-5`)
- [x] **Volume de mensagens** (`lg:col-span-8`, vs `Budget Overview`): legenda `Recebidas` x `Enviadas`, totais resumidos, `BarChart` duplo (`radius={[6,6,0,0]}`, `maxBarSize={20}`, grade horizontal sutil, tooltip escuro). Estado vazio limpo sem borda tracejada.
- [x] **Conversas recentes** (`lg:col-span-4`, vs `Recent Transactions`): abas `Todas`, `Não lidas`, `IA ativa`, até 4 conversas (avatar `36×36px`, nome, prévia de 1 linha, horário/data, badge de não lidas, seta `>`) e botão `"Ver todas"` para `/inbox`.

### Row 3 — Funnel Distribution
- [x] **Distribuição do funil**: card único com linhas divididas por hairline (`8px` ponto da cor da etapa, barra proporcional `h-2`, contagem + `%`, valor estimado `tabular-nums`).

### States & Section 1 Audit
- [x] `DashboardSkeleton` com geometria exata de todos os cards, gráfico, lista e barras (respeita `prefers-reduced-motion`).
- [x] Estados de erro (`"Tentar novamente"`), offline e vazio sem bordas tracejadas.
- [x] Zero microtextos em caixa alta/monospace, zero cards dentro de cards, zero alertas azuis, zero gradientes ou brilhos.

---

## Phase 3: Usuário, Integrações, Configurações & Suporte Oficial

### Suporte Oficial (`AppLayout.tsx` & `AppShell.tsx`)
- [x] Botão `"Falar com o suporte"` abre modal com os dois canais oficiais: WhatsApp (`+55 41 9885-0821` / `https://wa.me/554198850821`) e e-mail (`support@flowik.online`).

### Usuário (`/usuario` — `Design CRM/acont.jpg`)
- [x] Cabeçalho `"Meu perfil"` + subtítulo neutro + ícones Busca/Sino.
- [x] Card `"Informações do perfil"` (`lg:col-span-8`): foto `64×64px` com `Alterar foto` e `Remover`, campos `Nome`, `Sobrenome`, `E-mail`, `Telefone`, `Idioma`, `Fuso horário`, validação Zod + sanitização.
- [x] Pilha direita (`lg:col-span-4`): `"Status da conta"`, `"Segurança"` (`Alterar senha` com reautenticação + barra de força, `Autenticação em dois fatores` TOTP, `Sessões ativas`), `"Zona de perigo"` (reautenticação + confirmação `EXCLUIR`).
- [x] `UsuarioSkeleton` geométrico.

### Integrações (`/integracoes` — `Design CRM/integrações.jpg`)
- [x] Abas `Todos os apps`, `Conectados`, `Desconectados` com contadores + busca + popover `Filtrar`.
- [x] Grade responsiva `4 colunas` desktop (`2` tablet, `1` mobile) com os 10 apps: `Google Calendar`, `Google Sheets`, `WhatsApp`, `Notion`, `Webhooks`, `Telegram`, `Instagram Direct`, `Facebook Messenger` (ativos) + `OLX` e `Webmotors` (`Em breve` + `Avisar-me`).
- [x] Liberação por plano em `config/access.ts` (`start`: Calendar, Sheets, WhatsApp; `professional`/`business`: todos os apps ativos) e validação server-side (`POST`, `PATCH`, `DELETE`, `test`).
- [x] Modal de configuração/teste ao vivo com escopos mínimos, RBAC (`owner`/`admin`), confirmação antes de desconectar e `IntegracoesSkeleton`.

### Configurações (`/configuracoes` — `Design CRM/acont.jpg` & `Design CRM/config.jpg`)
- [x] 6 abas underline: `Conta`, `Equipe` (com limite real do plano), `Notificações` (4 cards com toggle + `E-mail` e `Notificações push`, **SEM SMS**), `Privacidade e Segurança`, `Plano e Cobrança` (migrado da sidebar, barras de uso + portal Stripe), `Localização`.
- [x] `ConfiguracoesSkeleton` geométrico.

---

## Phase 4: Contatos, Inbox, Agenda, Agentes, Assistente, Conexões, Produtos, Relatórios & Consumo

### Contatos (`ContatosPage.tsx` — `Design CRM/page 3.jpg`)
- [x] `PageHeader` com `Exportar Excel` + `Novo contato`.
- [x] Aba padrão `Tabela` com `SegmentedControl` (`Tabela` | `Kanban` drag-and-drop preservado).
- [x] Abas `Todos`, `Quentes`, `Mornos`, `Frios` via `classifyLeadQualification`, busca e popover `Filtrar`.
- [x] Tabela com checkbox, avatar circular `36px`, valor `tabular-nums`, status (badge + ponto da etapa), origem, data/hora em 2 linhas, ações e `PaginationBar`.
- [x] `ContatosSkeleton`, `EmptyStateCard`, `ErrorStateCard` e drawer lateral 100% em tokens `--crm-*`.

### Inbox (`InboxPage.tsx` — `Transactions` + `Recipients`)
- [x] 3 colunas em tokens `--crm-*` (lista `310px`, chat central, painel do contato `310px` em `xl:`).
- [x] Supabase Realtime (`contacts` + `messages`), `scrollTop` em `viewportRef`, envio `waha-send` + fallback, respostas rápidas (`/ola`, `/proposta`, `/agendar`, `/pix`) sem `font-mono`.
- [x] `InboxListSkeleton`, `InboxMessagesSkeleton` e `EmptyStateCard`.

### Agenda (`AgendaPage.tsx` — `Transactions` header/tabs/filters)
- [x] `SegmentedControl` (`Mês` | `Semana` | `Lista`), navegação mensal/semanal, botão `Hoje` e popover `Filtrar`.
- [x] Grade de calendário 7 colunas 100% em tokens `--crm-*`, destaque do dia atual, pills semânticas escuras, modal CRUD e Realtime preservados.
- [x] `AgendaSkeleton`, `EmptyStateCard` e `ErrorStateCard`.

### Agentes (`RoteadoresPage.tsx` — `Design CRM/page.jpg`)
- [x] Removidos alerta azul `<Info>`, header com gradiente, 4 caixas aninhadas e `border-t-2`.
- [x] Lista vertical fiel a `Recipients`: avatar `44px`, nome, resumo em 1 linha, `StatusBadge` clicável (`Ativo` / `Em pausa`), botões **Editar**, **Excluir** e **Abrir (`>`)**.
- [x] Bloco superior de criação, regras de roteamento, mensagem de transferência humana, modal com `UnderlineTabs` e `AgentesSkeleton`.

### Assistente (`OSIntelligencePage.tsx` — Style Guide & Components)
- [x] Removida saudação `"Bem-vindo de volta"` e logo orbital; substituída por `flowik-mark.svg` oficial + `"Assistente Flowik"`.
- [x] Sidebar de histórico, barra de cota semanal `tabular-nums`, 4 atalhos em cards planos, composer em tokens `--crm-*` e skeletons geométricos.

### Conexões (`ConexoesPage.tsx` — `Design CRM/integrações.jpg`)
- [x] Cartões estilo `Integrations` para sessões WAHA e APIs externas (`W-API`, `Z-API`, `Evolution`), tile `#25D366`, `ToggleSwitch`, URL de webhook copiável e modal QR escuro.
- [x] Zero `border-dashed`, zero `bg-white`, zero `font-mono`; `ConexoesSkeleton` e `EmptyStateCard`.

### Produtos (`ProdutosPage.tsx` — `Design CRM/page 3.jpg`)
- [x] Abas `Todos` / `Ativos` / `Inativos`, busca + popover `Filtrar` por categoria, tabela com miniatura, `tabular-nums`, `StatusBadge`, `PaginationBar`.
- [x] Modais de CRUD e importação CSV 100% em tokens `--crm-*`; `ProdutosSkeleton` e `EmptyStateCard`.

### Relatórios (`RelatoriosPage.tsx` — `Dashboard` + `Transactions`)
- [x] Corrigido filtro de `appointments` para `.gte('inicio', since)` (substituindo `data_hora`).
- [x] `UnderlineTabs` (`Comercial`, `Atendimento`, `Financeiro`) + `SegmentedControl` (`90D`, `30D`, `7D`, `Tudo`), KPIs planos, gráficos `BarChart` Recharts, tabela/lista hairline e exportação Excel preservada.
- [x] `RelatoriosSkeleton`, `EmptyStateCard` e `ErrorStateCard`.

### Consumo (`ConsumoPage.tsx` — `Dashboard` + `Account Status`)
- [x] Layout 8/4: grade 2×2 de medidores com alertas (`70%`, `85%`, `100%`) e contagem real de mensagens WhatsApp enviadas + card `Status da conta`.
- [x] Zero `font-mono`, zero `uppercase`; `ConsumoSkeleton`.

---

## Phase 5: Final QA (`QA_PHASE5_REPORT.md`)
- [x] Auditoria `axe-core` WCAG 2.0/2.1 A/AA: **0 violações** nas 13 rotas do CRM.
- [x] CLS máximo `0.0007` (meta `< 0.05`).
- [x] Zero erros de console, zero `pageerror`, zero overflow horizontal em `1440×900`, `1920×1080` e `390×844`.
- [x] Redirects `/crm/campanhas` e `/crm/chamadas` → `/crm/dashboard` confirmados.
- [x] Tipografia `Inter Tight` e `prefers-reduced-motion: reduce` (`.crm-skeleton`) validados.
- [x] Suíte Vitest completa: **22/22 arquivos · 105/105 testes aprovados**.
- [x] Correção mobile: ícones Busca/Sino ocultados dentro de `PageHeader` abaixo de `lg` (`fintech.tsx`).
- [x] Limpeza residual em `AdminPage.tsx` (`Sparkles` → `Bot`, `text-[#1A1B25]` e `font-mono` removidos).

---

## Phase 6: Light Mode (`VISUAL_DIFF_PHASE6.md`)
- [x] Tokens `[data-crm-theme="light"]` e `--crm-sidebar-*` em `index.css` e isolados em `.crm-theme[data-crm-theme="light"]` em `src/app/globals.css`.
- [x] `ThemeContext` + script inline anti-flash em `index.html` persistindo `flowik:crm-theme` no `localStorage`.
- [x] Alternância de tema disponível em 3 pontos: botão circular no `PageHeader` (desktop), barra superior mobile, menu do usuário e card `Aparência` em `Configurações > Conta`.
- [x] Sidebar permanece escura (`#090A0F`) com pílula ativa e cartão de suporte claros (`--crm-inverse-*`) idêntico ao Figma.
- [x] Gráficos (`DashboardPage`, `RelatoriosPage`), badges (`StatusBadge`, `AgendaPage`), `IntegracoesPage` e logo no canvas (`.crm-logo-mark-canvas`) adaptados para ambos os temas.
- [x] Auditoria `axe-core` WCAG 2.0/2.1 A/AA no modo claro: **0 violações** nas **13/13 rotas**, CLS máximo **`0.0007`**.
