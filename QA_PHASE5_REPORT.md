# Relatório de QA Final — Fase 5 (`QA_PHASE5_REPORT.md`)

> **Escopo:** Auditoria automatizada `axe-core` (WCAG 2.0/2.1 A/AA), contraste, CLS, responsividade (`1440×900`, `1920×1080`, `390×844` + gaveta mobile), redirecionamentos, `prefers-reduced-motion`, tipografia `Inter Tight`, limpeza de `AdminPage.tsx` e execução integral da suíte de testes do repositório.

---

## Resumo Executivo

| Métrica | Alvo | Resultado | Status |
|---|---|---|---|
| **Rotas auditadas (`axe-core` WCAG 2.0/2.1 A/AA)** | 13 rotas | **13/13** | OK |
| **Violações `axe-core` AA** | `0` | **`0`** em todas as 13 rotas | OK |
| **CLS máximo (`PerformanceObserver`)** | `< 0.05` | **`0.0007`** (71× abaixo do limite) | OK |
| **Erros de console / runtime (`pageerror`)** | `0` / `0` | **`0` / `0`** | OK |
| **Overflow horizontal (`1440×900`, `1920×1080`, `390×844`)** | `false` | **`false`** em todas as larguras | OK |
| **Redirect `/crm/campanhas` e `/crm/chamadas`** | `/crm/dashboard` | `/crm/dashboard` | OK |
| **Tipografia `Inter Tight` no `body`** | `true` | `true` | OK |
| **`prefers-reduced-motion: reduce` em `.crm-skeleton`** | `none` | `none` | OK |
| **Suíte Vitest completa (`npm test`)** | todos passando | **22/22 arquivos · 105/105 testes** | OK |
| **Build Vite CRM (`tsc -b && vite build`)** | exit `0` | exit `0` (`CSS 54.20 kB`) | OK |

---

## Resultado por Rota (13 Rotas do CRM)

| Rota | Tela | CLS | Overflow 1440 | Violações `axe` AA |
|---|---|---|---|---|
| `/crm/dashboard` | Dashboard | `0` | `false` | `0` |
| `/crm/inbox?contato=c1` | Inbox | `0.0002` | `false` | `0` |
| `/crm/contatos` | Contatos | `0` | `false` | `0` |
| `/crm/agenda` | Agenda | `0` | `false` | `0` |
| `/crm/assistente` | Assistente | `0.0007` | `false` | `0` |
| `/crm/roteadores` | Agentes | `0` | `false` | `0` |
| `/crm/conexoes` | Conexões | `0` | `false` | `0` |
| `/crm/integracoes` | Integrações | `0` | `false` | `0` |
| `/crm/produtos` | Produtos | `0.0002` | `false` | `0` |
| `/crm/relatorios` | Relatórios | `0` | `false` | `0` |
| `/crm/consumo` | Consumo | `0` | `false` | `0` |
| `/crm/configuracoes` | Configurações | `0` | `false` | `0` |
| `/crm/usuario` | Usuário | `0` | `false` | `0` |

---

## Correções Aplicadas Durante o QA da Fase 5

1. **`InboxPage.tsx` (`select-name`):** Adicionados `aria-label` nos selects de filtro de estágio, estágio do funil e origem no painel do contato.
2. **`AgendaPage.tsx` (`color-contrast`):** Removido `opacity-55` das células de dias fora do mês atual, substituído por `bg-[var(--crm-bg)]/70` + `text-[var(--crm-text-subtle)]` mantendo contraste AA.
3. **`RoteadoresPage.tsx` (`label` + `select-name`):** Adicionados `aria-label` nos selects de condição/destino das regras de roteamento e no `textarea` de mensagem de transferência humana.
4. **`ConfiguracoesPage.tsx` (`label` + `select-name`):** Associados `htmlFor`/`id` entre rótulos e controles de `Workspace ativo` e `Nome do workspace`.
5. **`AdminPage.tsx` (limpeza de legado):** Substituído `Sparkles` por `Bot`, removido `hover:text-[#1A1B25]` e `font-mono` nos campos de IA.
6. **`fintech.tsx` (mobile UX):** Adicionado `hidden lg:inline-flex` nos ícones Busca/Sino dentro de `PageHeader` para evitar duplicidade com a barra superior mobile (`390×844`).

---

## Capturas Verificadas (`visual-diff-phase5/`)
- `dashboard-1440.png` (1440×900)
- `dashboard-1920.png` (1920×1080)
- `dashboard-mobile-390.png` (390×844)
- `drawer-mobile-390.png` (390×844, menu lateral móvel aberto)
- `contatos-mobile-390.png` (390×844)
