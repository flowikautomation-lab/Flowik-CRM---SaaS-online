# Relatório de Comparação Visual — Fase 3 (Usuário, Integrações, Configurações e Suporte)

> **Escopo:** Implementação fiel ao Figma das páginas `/usuario` (`UsuarioPage.tsx`), `/integracoes` (`IntegracoesPage.tsx`), `/configuracoes` com 6 abas incluindo `Plano e Cobrança` (`ConfiguracoesPage.tsx`) e modal oficial de suporte em `AppLayout.tsx` / `AppShell.tsx`, além do backend completo de integrações externas (`config/access.ts`, `src/lib/integrations/channels.ts`, `src/app/api/integrations/channels/route.ts`, `test/route.ts`) e migração aditiva `supabase/migrations/202612190001_expand_app_integrations.sql`.
>
> **Capturas geradas (Playwright + Chromium):**
> - `usuario-1440.png` (1440×900, Meu perfil)
> - `support-modal-1440.png` (1440×900, modal "Suporte Flowik" com WhatsApp `+55 41 9885-0821` e e-mail `support@flowik.online`)
> - `integracoes-1440.png` (1440×900, grade de 10 apps — 8 ativos + OLX/Webmotors `Em breve`)
> - `integracoes-modal-1440.png` (1440×900, modal de configuração/teste WhatsApp WAHA e Cloud API)
> - `integracoes-1920.png` (1920×1080, grade de integrações)
> - `configuracoes-conta-1440.png` (1440×900, aba Conta + etapas do funil)
> - `configuracoes-notificacoes-1440.png` (1440×900, aba Notificações — apenas E-mail e Push)
> - `configuracoes-plano-1440.png` (1440×900, aba Plano e Cobrança com Status da conta e uso do ciclo)

---

## Medições e Validações Verificadas

| Verificação | Alvo | Resultado | Status |
|---|---|---|---|
| **SMS em `Configurações > Notificações`** | `false` | `false` (validado em Playwright e Vitest) | OK |
| **Erros de console (Playwright)** | `0` | `0` | OK |
| **Typecheck raiz (`tsc --noEmit`)** | exit `0` | exit `0` | OK |
| **Build Vite CRM (`tsc -b && vite build`)** | exit `0` | exit `0` | OK |
| **Testes Vitest Fase 3 (`phase3-pages-fidelity.test.ts`)** | todos passando | `3/3` aprovados | OK |
| **Suporte oficial (`AppLayout` e `AppShell`)** | E-mail + WhatsApp | `support@flowik.online` e `+55 41 9885-0821` (`wa.me/554198850821`) | OK |
| **Acesso por plano (`config/access.ts`)** | Start = 3 apps | `start`: Calendar, Sheets, WhatsApp; demais planos: todos os 8 ativos | OK |
| **Remoção de `"em tempo real"` em Webhooks** | `false` | Ajustado para `"automaticamente"` em `IntegracoesPage.tsx` e recompilado | OK |

---

## Comparação Seção a Seção vs Frames de Referência

| Tela / Seção | Frame de Referência | Resultado |
|---|---|---|
| **Meu perfil (`/usuario`)** | `Design CRM/acont.jpg` (`Settings > Account`) | Layout 2 colunas: `Informações do perfil` (foto + Alterar/Remover, campos com validação Zod), `Status da conta` (`Verificado`, plano, membro desde), `Segurança` (Alterar senha com reauth + barra de força, MFA TOTP real, Sessões ativas) e `Zona de perigo` (Desativar / Excluir conta com confirmação `"EXCLUIR"`). |
| **Integrações (`/integracoes`)** | `Design CRM/integrações.jpg` | Abas `Todos os apps / Conectados / Desconectados` com contadores, busca e botão `Filtrar`, grade 4 colunas (`2` tablet, `1` mobile), tiles coloridos de marca, botão `Conectar` / `Conectado` (verde) + toggle de sincronização, ícone de link externo, `OLX` e `Webmotors` com selo `Em breve` + botão `Avisar-me`, modal de configuração com seletor WAHA/Cloud API, URL de webhook copiável, teste de conexão real e confirmação de desconexão. |
| **Configurações > Conta** | `Design CRM/acont.jpg` | Seletor e edição de workspace + gestão de etapas do funil em cards planos sem bordas aninhadas. |
| **Configurações > Notificações** | `Design CRM/config.jpg` (`48. Setting - Notifications`) | 4 cartões com toggles (`Notificações gerais`, `Alertas de novas conversas`, `Alertas de limite do plano`, `Resumo semanal de desempenho`) + cartão `Método de notificação` com checkboxes apenas para `E-mail` e `Notificações push` (sem SMS). |
| **Configurações > Plano e Cobrança** | `Account Status` (`Design CRM/acont.jpg`) | Cartão lateral `Status da conta` (`Plano atual`, `Status`, `Renovação`), `Uso do ciclo` com barras de progresso (`Leads no ciclo`, `Usuários ativos`, `Créditos de IA`) e `Faturas e forma de pagamento` com portal Stripe e upgrade. |
| **Modal de Suporte** | Cartão `Need Support?` | Modal `Suporte Flowik` acionado pelo botão `Falar com o suporte` (ou ícone recolhido) exibindo WhatsApp `+55 41 9885-0821` e e-mail `support@flowik.online`. |
| **Skeletons** | — | `UsuarioSkeleton`, `IntegracoesSkeleton` e `ConfiguracoesSkeleton` geométricos com `prefers-reduced-motion`. |

---

## Limpeza da Seção 1 ("Cara de IA") Aplicada na Fase 3
- Zero labels em monoespaçada ou caixa alta rastreada.
- Zero cards com borda aninhados em `Usuário`, `Integrações` e `Configurações`.
- Zero alertas azuis com ícone `"i"`, zero `"Tempo real"`, zero `"Omnichannel"`/`"Voz IA"`, zero bordas tracejadas.
- Ajuste pontual pós-captura: texto do card **Webhooks** alterado de `"em tempo real"` para `"automaticamente"`.

## Decisões Ainda Pendentes do Usuário (para Fases seguintes)
1. Arquivo oficial da logo Flowik em SVG (atualmente usando `flowik-mark.svg` vetorizado).
2. URL duplicada/editável do Figma com acesso MCP para leitura direta de variáveis.
