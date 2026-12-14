# Plano de Implementação — Assistente Comercial com IA Generativa (Multi-Tenant e Seguro)

Este documento detalha a arquitetura, segurança, banco de dados, Edge Functions e interface para a nova página de **Assistente Comercial IA**, o campo de configuração de provedor LLM no painel do **Super ADM**, a blindagem de APIs no front-end e os controles de **rate-limit** e **cota semanal de 1.000 caracteres por usuário**.

> [!IMPORTANT]
> Nenhuma alteração de código será aplicada até sua aprovação explícita deste plano.

---

## 1. Visão Geral da Arquitetura

O fluxo garante que **nenhuma chave de IA ou token sensível trafegue pelo navegador**, que **dados de diferentes empresas (tenants) jamais se cruzem** e que picos de uso da IA **nunca travem ou derrubem o CRM**.

```mermaid
flowchart LR
    UI["Nova Página: Assistente IA\n(React + Contador 1.000 chars)"] -->|"JWT + tenant_id + mensagem"| EF["Edge Function: crm-ai-assistant"]
    ADM["Super ADM: Config Provedor LLM\n(AdminPage)"] -->|"JWT Super ADM"| EF_ADM["Edge Function: admin-ai-config"]
    EF_ADM -->|"Criptografa AES-GCM"| DB[("Supabase Postgres\n(RLS Ativa)")]
    EF -->|"1. Valida JWT & tenant_members\n2. Rate-Limit + Lock Concorrência\n3. Consome Cota 1.000 chars/sem"| DB
    EF -->|"4. Lê Contexto CRM via JWT (RLS)\n(Leads, Produtos, Agenda, Funil)"| DB
    EF -->|"5. Timeout 25s + Tool Calling"| LLM["Provedor LLM\n(OpenAI / Gemini / Anthropic / Groq)"]
```

---

## 2. Banco de Dados e Isolamento Multi-Tenant (`010_ai_assistant.sql`)

Criaremos uma nova migration isolada com **RLS rigorosa** em todas as tabelas:

1. **`public.platform_ai_settings`** *(Acesso exclusivo no servidor via `service_role`)*:
   - Campos: `id`, `provider` (`openai` | `gemini` | `anthropic` | `openai_compatible`), `model`, `base_url`, `api_key_encrypted`, `api_key_masked` (ex: `sk-••••9a2f`), `ativo`, `max_output_tokens`, `atualizado_por`, `atualizado_em`.
   - **RLS:** `REVOKE ALL` para `anon` e `authenticated`. Nenhum usuário (nem mesmo no browser do Super ADM) lê `api_key_encrypted` diretamente — apenas a Edge Function de administração salva a chave criptografada e devolve a versão mascarada.

2. **`public.ai_chat_threads` e `public.ai_chat_messages`** *(Histórico de conversas do Assistente)*:
   - Colunas principais: `id`, `tenant_id`, `user_id`, `titulo`, `criado_em`, `atualizado_em` (threads) e `id`, `thread_id`, `tenant_id`, `user_id`, `role` (`user` | `assistant` | `tool`), `conteudo`, `char_count`, `actions_taken` (jsonb), `criado_em`.
   - **RLS:** Política estrita `user_id = auth.uid() AND public.is_member(tenant_id)` para garantir que um usuário nunca veja conversas de outro workspace nem de outro colaborador.

3. **`public.ai_usage_weekly`** *(Controle atômico dos 1.000 caracteres/semana)*:
   - Chave única: `(user_id, week_start)` onde `week_start` é calculado no servidor em `America/Sao_Paulo` (`date_trunc('week', now() AT TIME ZONE 'America/Sao_Paulo')::date`).
   - Colunas: `chars_used` (`int`, `CHECK (chars_used >= 0 AND chars_used <= 1000)`), `requests_count`, `atualizado_em`.
   - **Observação importante:** o limite de **1.000 caracteres por semana por usuário** será validado de forma **atômica via RPC `consume_ai_weekly_quota`** no PostgreSQL com `INSERT ... ON CONFLICT DO UPDATE` + checagem `chars_used + p_chars <= 1000`, evitando race condition (ex: enviar 2 abas ao mesmo tempo para burlar o limite).

4. **`public.ai_rate_limits`** *(Proteção anti-spam e estabilidade)*:
   - Registra janela curta por `user_id` e por `tenant_id` e trava de requisição simultânea (`in_flight_until`).

---

## 3. Segurança, Rate-Limit e Blindagem de APIs no Front-End

### 3.1. Proteção contra abusos e travamento do CRM
- **Limite semanal de entrada:** Máximo de **1.000 caracteres enviados por usuário por semana** (contados pelo tamanho da mensagem enviada pelo usuário, validado no front-end para UX e imposto de forma intransponível no back-end).
- **Rate-Limit de frequência (HTTP 429):**
  - Máximo de **6 requisições por minuto** e **20 por hora** por usuário.
  - Máximo de **25 requisições por minuto** por workspace (`tenant_id`).
  - **Lock de concorrência:** Máximo de **1 requisição em andamento por usuário** (bloqueia envio duplo enquanto a IA está respondendo, com expiração de segurança de 30s).
- **Proteção contra travamento da aplicação:**
  - `AbortController` com timeout máximo de **25 segundos** nas chamadas à API do provedor de IA.
  - Paginação e limitação estrita do contexto enviado à LLM (ex: top 15 leads relevantes ou em estágios ativos, top 20 produtos ativos, últimos 10 agendamentos e últimas 8 mensagens da thread) — evitando payloads gigantes e queries pesadas que afetem o `Inbox`, `Contatos` ou `Dashboard`.
  - Uso de consultas direcionadas (RPC/tools sob demanda) em vez de carregar o banco inteiro em memória.

### 3.2. Proteção de APIs sensíveis expostas no Front-End
Além de manter a **API Key da LLM 100% fora do front-end** (criptografada com AES-GCM usando secret de ambiente no Supabase Edge Functions):
- **Auditoria em [ConexoesPage.tsx](file:///c:/Users/Maria%20Rodrigues/Documents/CRM%20-%20OS%20Automation/frontend/src/pages/ConexoesPage.tsx):** Hoje os campos `token` e `client_token` de `whatsapp_api_configs` são retornados no `SELECT` do cliente e exibidos via toggle. Vamos proteger esses segredos criando uma Edge Function (`whatsapp-api-config`) para salvar/mascarar credenciais e restringir o `SELECT` direto de colunas sensíveis no front-end (exibindo apenas `token_masked`, ex: `••••8f12`).
- **Auditoria geral de chaves:** Garantir que nenhuma variável `VITE_*` contenha segredos privados (`SERVICE_ROLE`, `WAHA_API_KEY`, chaves de LLM ou tokens externos), mantendo no front-end apenas `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.

---

## 4. Super ADM: Configuração do Provedor de IA

Em [AdminPage.tsx](file:///c:/Users/Maria%20Rodrigues/Documents/CRM%20-%20OS%20Automation/frontend/src/pages/AdminPage.tsx):
- Nova aba **"IA Comercial (LLM)"**, acessível exclusivamente quando `profile.is_super_admin === true` (e validada no servidor via `is_super_admin()` na Edge Function `admin-ai-config`).
- Campos disponíveis:
  1. **Provedor de IA:** OpenAI, Google Gemini, Anthropic (Claude) ou Endpoint Compatível OpenAI (Groq, OpenRouter, Together, etc.).
  2. **Modelo:** Seleção ou campo customizado (ex: `gpt-4o-mini`, `gemini-2.5-flash`, `claude-3-5-haiku-latest`).
  3. **API Key do Provedor:** Input tipo `password`; ao salvar, o servidor criptografa e grava no banco, exibindo no painel apenas o status `"Chave ativa (••••XXXX)"` sem jamais devolver a chave real.
  4. **URL Base (opcional):** Para provedores compatíveis.
  5. **Interruptor Global + Botão "Testar Conexão":** Permite ao Super ADM validar a chave com uma requisição mínima antes de liberar aos clientes.

---

## 5. Capacidades do Assistente Comercial (Com Tool Calling Multi-Tenant)

A Edge Function `crm-ai-assistant` instanciará um **Supabase Client autenticado com o JWT do próprio usuário**, garantindo que **toda leitura e escrita passe pelas políticas RLS do PostgreSQL** somadas ao filtro explícito `.eq('tenant_id', tenantId)`.

### Dados que a IA consulta (somente do workspace ativo do usuário):
- **Usuário e Workspace:** Nome/papel do usuário logado, nome/fuso do workspace, estágios do funil (`pipeline_stages`).
- **Contatos / Leads:** Nome, telefone, empresa, canal de origem, custo do lead, valor estimado, estágio atual, tags, notas, status da IA no WhatsApp (`ia_pausada`) e resumo das últimas mensagens (`messages`).
- **Produtos e Serviços:** Catálogo ativo (`products` — nome, SKU, categoria, preço, estoque, descrição).
- **Agenda e Métricas:** Compromissos próximos (`appointments`), resumo comercial do funil e sessões/roteadores conectados (somente status e nomes, sem tokens).
- **Mapa de Páginas do CRM:** Sabe explicar onde cada recurso está e gerar atalhos clicáveis diretos para `/dashboard`, `/inbox?contato=...`, `/contatos`, `/agenda`, `/conexoes`, `/produtos`, `/roteadores`, `/relatorios` e `/configuracoes`.

### Ações de Gestão Comercial que a IA executa via Tools (auditadas):
1. **`buscar_leads` / `resumo_pipeline`**: Filtra leads por estágio, canal, nome, empresa ou maior valor.
2. **`consultar_produtos`**: Busca produtos/serviços para montar propostas ou responder dúvidas comerciais.
3. **`atualizar_lead`**: Move estágio no funil, atualiza `valor_estimado`, `canal`, `custo`, `empresa`, `tags` ou adiciona `notas`.
4. **`criar_lead`**: Cadastra um novo lead no pipeline do workspace.
5. **`criar_agendamento`**: Cria compromisso na `AgendaPage` vinculado a um contato existente.
6. **`gerar_mensagem_comercial`**: Redige scripts de abordagem, follow-up, quebra de objeções ou proposta personalizada usando os dados reais do lead + produto do cliente.

---

## 6. Nova Página no Front-End: `AssistenteIAPage.tsx`

Seguindo a referência visual anexada (painel esquerdo de histórico + área central focada no chat) e harmonizada com o design corporativo do CRM (padrão SugarCRM, sem emojis, suporte total a modo claro e modo escuro cinza grafite):

- **Item no Menu Lateral ([AppLayout.tsx](file:///c:/Users/Maria%20Rodrigues/Documents/CRM%20-%20OS%20Automation/frontend/src/components/layout/AppLayout.tsx)):** `Assistente IA` (ícone `Sparkles` ou `BotMessageSquare` da `lucide-react`), no grupo **Comercial** ou **Automação**.
- **Estrutura da Página (`/assistente`):**
  1. **Painel Esquerdo (Histórico e Cota):**
     - Botão `+ Nova Conversa`.
     - Lista de conversas anteriores do usuário no workspace atual (`Últimos 30 dias`), com opção de renomear/excluir.
     - Card inferior compacto de **Consumo Semanal**: barra de progresso `X / 1.000 caracteres usados esta semana` + data/hora do reset semanal.
  2. **Área Central (Workspace de Chat Comercial):**
     - **Tela Inicial (quando nova conversa):** Saudação com o nome do usuário/empresa e **4 cartões de atalho comercial** (ex: *"Resumir meu funil e leads quentes"*, *"Sugerir follow-up para leads parados"*, *"Montar proposta com meus produtos"*, *"Analisar canais com melhor ROI"*).
     - **Mensagens:** Bolhas limpas corporativas, renderização estruturada, badges discretas mostrando quais ações a IA executou no CRM (ex: `Lead atualizado • Estágio movido para Qualificado`) e botões de atalho direto para páginas/contatos citados.
     - **Barra de Envio:** Textarea com **contador ao vivo de caracteres** (`restantes na semana` e limite de envio), aviso claro caso atinja 1.000 caracteres na semana ou `rate-limit`, e indicador de carregamento sem travar a troca de páginas.

---

## 7. Ordem de Execução (Fases)

| Fase | Entregável | Arquivos Principais |
|---|---|---|
| **1** | Migration SQL + RLS + RPCs atômicas de cota (1.000 chars/sem) e rate-limit | `supabase/migrations/010_ai_assistant.sql`, `frontend/src/types/database.ts` |
| **2** | Edge Functions seguras (`admin-ai-config`, `crm-ai-assistant`, `whatsapp-api-config`) | `supabase/functions/admin-ai-config/`, `supabase/functions/crm-ai-assistant/`, `supabase/functions/whatsapp-api-config/` |
| **3** | Painel do Super ADM para configurar/testar chave de IA + blindagem de tokens em Conexões | `frontend/src/pages/AdminPage.tsx`, `frontend/src/pages/ConexoesPage.tsx` |
| **4** | Nova página **Assistente IA** + rota e item no menu lateral | `frontend/src/pages/AssistenteIAPage.tsx`, `frontend/src/App.tsx`, `frontend/src/components/layout/AppLayout.tsx` |
| **5** | Build completo (`tsc -b && vite build`), testes de limite/isolamento e validação | Verificação em build + checklist de segurança |

---

## Pontos para Sua Confirmação Antes de Iniciar
1. **Acesso por papel dentro do workspace:** Todos os membros do workspace (`owner`, `admin` e `agente`) poderão usar o Assistente Comercial (cada um com sua cota individual de 1.000 caracteres/semana), ou apenas `owner`/`admin`?
2. **Ações automáticas da IA no CRM:** Prefere que a IA execute alterações diretamente (ex: mover estágio, criar agendamento) quando você pedir no chat, ou prefere um botão **"Confirmar ação"** antes de gravar no banco?
3. **Aprovação:** Posso iniciar a implementação seguindo este plano?
