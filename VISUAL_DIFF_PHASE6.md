# Relatório de Comparação Visual — Fase 6 (Modo Claro do Flowik CRM)

> **Alvo visual:** Linguagem 1:1 das capturas `Design CRM/*.jpg` (*Fintech Dashboard UI Kit*) — canvas claro (`#F8F9FB`), cards brancos (`#FFFFFF`), bordas hairline (`#DFE1E6`), botões primários escuros (`#0D0D12`), preservando a **sidebar escura `#090A0F`** com pílula ativa e cartão de suporte brancos.

---

## Medições Verificadas (Playwright + `axe-core` WCAG 2.0/2.1 A/AA)

| Verificação | Alvo | Resultado | Status |
|---|---|---|---|
| **Tema inicial** | `dark` | `dark` | OK |
| **Alternância pelo botão do cabeçalho** | `light` (`DOM` + `localStorage`) | `dom: "light"`, `stored: "light"` | OK |
| **Persistência após `reload()`** | `light` | `light` | OK |
| **Rotas auditadas no modo claro** | 13 rotas | **13/13** | OK |
| **Violações `axe-core` AA (modo claro)** | `0` | **`0`** em todas as 13 rotas | OK |
| **CLS máximo (`PerformanceObserver`)** | `< 0.05` | **`0.0007`** | OK |
| **Overflow horizontal (`1440×900` e `1920×1080`)** | `false` | **`false`** | OK |
| **Erros de console / `pageerror`** | `0` / `0` | **`0` / `0`** | OK |
| **Suíte Vitest completa (`npm test`)** | todos passando | **23/23 arquivos · 109/109 testes** | OK |
| **Build Vite CRM (`tsc -b && vite build`)** | exit `0` | exit `0` (`6.83s`, `CSS 56.97 kB`) | OK |

---

## Destaques da Implementação
- **Sem flash (FOUC):** script inline em `CRM - FLOWIK Automation/frontend/index.html` aplica `data-crm-theme` e `color-scheme` antes do primeiro paint.
- **Sidebar escura isolada:** tokens `--crm-sidebar-*` garantem contraste constante na navegação lateral, no menu mobile e no rodapé em ambos os temas.
- **Logo adaptativa:** `.crm-logo-mark-canvas` converte o símbolo oficial `flowik-mark.svg` para `#0D0D12` no canvas claro (ex.: `Assistente Flowik`), mantendo-o branco `#F8F9FB` na sidebar escura.
- **Gráficos & Badges:** `DashboardPage`, `RelatoriosPage`, `StatusBadge`, `AgendaPage` e `IntegracoesPage` usam tokens semânticos (`--crm-chart-*`, `--crm-*-text`, `--crm-*-soft`) com contraste AA garantido nos dois modos.
- **Pontos de alternância:** ícone Sol/Lua no cabeçalho (`PageHeader` + barra mobile), item `Tema claro` / `Tema escuro` no menu do usuário e card `Aparência` (`Escuro` \| `Claro`) em `Configurações > Conta`.
- **Landing page intacta:** tokens no Next.js ficam estritamente isolados sob `.crm-theme[data-crm-theme="light"]` em `src/app/globals.css`.

---

## Capturas Inspecionadas (`visual-diff-phase6/`)
- `dashboard-light-1440.png` / `dashboard-light-1920.png`
- `contatos-light-1440.png`
- `inbox-light-1440.png`
- `agenda-light-1440.png`
- `agentes-light-1440.png`
- `assistente-light-1440.png`
- `integracoes-light-1440.png`
- `relatorios-light-1440.png`
- `configuracoes-light-1440.png`
- `usuario-light-1440.png`
