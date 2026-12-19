# Relatório de Comparação Visual — Fase 1 (Shell & Remoções)

> **Escopo:** Shell global (barra lateral, logo, botão de recolher, cartão `"Precisa de ajuda?"`, rodapé do usuário com menu popover, cabeçalho com utilitários de busca/sino, remoção de `Campanhas`, `Ligações`, saudação e rótulo `Omnichannel`).
> **Referência:** `Design CRM/deashbord.jpg` (Fintech Dashboard UI Kit).
> **Capturas geradas:**
> - `dashboard-1440-expanded.png` (1440×900, barra expandida — todos os 12 itens visíveis acima da dobra)
> - `dashboard-1440-collapsed.png` (1440×900, barra recolhida 72px)
> - `dashboard-1440-usermenu.png` (1440×900, menu popover do usuário aberto)
> - `dashboard-1920-expanded.png` (1920×1080, barra expandida)

---

## Medições Verificadas (Playwright + Chromium)

| Propriedade | Alvo Figma / Spec | Medido | Tolerância | Status |
|---|---|---|---|---|
| Largura da sidebar expandida | `240px` | `240px` | `±2px` | OK |
| Largura da sidebar recolhida | `72px` | `72px` | `±2px` | OK |
| Logo borderless SVG (`flowik-mark.svg`) | Carregada, sem caixa/borda | `36.66×22px`, `complete=true`, zero borda | Nítida em qualquer DPR | OK |
| Botão circular de recolher | Na borda direita, fundo claro inverse | `28×28px`, `x=225..253`, `rgb(255, 255, 255)` | `±2px` | OK |
| Pílula do item ativo | Fundo claro `#FFFFFF`, texto `#0D0D12`, raio `10px` | `rgb(255, 255, 255)` / `rgb(13, 13, 18)`, `10px`, `h=36px` | Exato | OK |
| Tipografia global (`body`) | `Inter Tight` | `"Inter Tight", ui-sans-serif, system-ui, ...` | Exato | OK |
| Título da página (`h1`) | `Heading 4` (`24px` / `600`) | `"Dashboard"`, `24px`, `600` | Exato | OK |
| Subtítulo neutro (sem saudação) | Curto, sem nome de usuário | `"Visão geral do atendimento e do funil"` | Exato | OK |
| Todos os 12 itens acima da dobra (1440×900) | Visíveis sem scroll | `Dashboard` → `Configurações` todos visíveis | Exato | OK |
| Redirecionamento `/crm/campanhas` | `/crm/dashboard` | `http://127.0.0.1:4179/crm/dashboard` | Exato | OK |
| Redirecionamento `/crm/chamadas` | `/crm/dashboard` | `http://127.0.0.1:4179/crm/dashboard` | Exato | OK |
| Rotas `/crm/usuario` e `/crm/integracoes` | Renderizam sem 404 | `"Meu perfil"` / `"Integrações"` | Exato | OK |
| Erros de console | `0` | `[]` (`0` erros) | Exato | OK |

---

## Ajustes Aplicados Após Inspeção Visual
1. **Ajuste de densidade vertical na sidebar (1440×900):** Na primeira captura, `Configurações` ficava abaixo da dobra por causa da altura de `40px` + espaçamento amplo entre grupos. Reduzido para `h-9` (`36px`) com `space-y-3.5` entre grupos e header `h-16` (`64px`) — agora todos os 12 itens ficam visíveis acima da dobra em `1440×900`.
2. **Proporção da marca no modo recolhido (72px):** A marca SVG no modo recolhido foi ajustada de `22px` para `17px` de altura para manter respiro limpo entre o símbolo e o botão circular de recolher.

---

## Pendências Mapeadas (Fora do Escopo da Fase 1 — Queued para Fase 2)
Os cards internos do **Dashboard** ainda exibem elementos da versão anterior que serão corrigidos integralmente na **Fase 2**:
- Card `Atendimento`: remover microtexto caixa alta `"RESUMO DO DIA"`, etiqueta `"Tempo real"` e card aninhado.
- Card `Pipeline Estimado`: remover legenda `"BRL · Real brasileiro"`.
- Card `Origem por Canal`: substituir por medidor `"Qualificação de leads"` (quente, morno, frio) e remover alerta azul tingido com ícone `"i"`.
- Adicionar lista `"Conversas recentes"` e seletor `24H` + seletor de datas / botão `Filtrar`.
- Skeletons específicos para cada card e gráfico do Dashboard.
