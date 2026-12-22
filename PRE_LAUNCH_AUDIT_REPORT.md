# Flowik CRM — Relatório de Auditoria Pré-Lançamento

**Data:** 22 de dezembro de 2026  
**Escopo:** Stripe Billing & Webhooks (Test/Live), Segurança Multi-Tenant & APIs, Performance & Escala (Banco + CRM SPA + Landing Page), Resiliência de Automações, Conformidade Legal (Termos de Uso / Privacidade / LGPD).

---

## 1. Stripe Billing, Webhooks e Liberação Automática de Planos

### Bloqueio atual para leitura dos 15 produtos de teste via MCP
A sessão OAuth atual do MCP da Stripe está autorizada **apenas para `livemode: true`** (`acct_1Uk2ZpGLp4Yurzo6`). Chamadas ao ambiente **Sandbox / Área Restrita (`livemode: false`)** foram recusadas pelo transporte.

- **Ação necessária (1 clique):** autorize o acesso ao Sandbox/Área Restrita pelo link oficial gerado pelo MCP da Stripe:  
  `https://access.stripe.com/mcp/oauth2/authorize/sessions/oases_VnqiHUFEGBdXvm`
- **Alerta encontrado no seu print da Stripe (Área Restrita):** o produto **`Business Anual - EUR`** está configurado como **`€ 10.116,00 EUR Por mês`** em vez de **`Por ano`**. Corrija o intervalo desse preço na Stripe antes dos testes.
- **Alerta no Webhook Live antigo:** o endpoint `we_1UmgAhGLp4Yurzo6D2zlo7ev` (em produção) aponta para `https://app.flowik.com/api/webhooks/stripe`. Ao migrar para produção, atualize para **`https://flowik.online/api/webhooks/stripe`** (e/ou o webhook do n8n `https://n8n-flowik-n8nrunnerpostgresollama-e64a7a-189-11-190-147.sslip.io/webhook/stripe-billing-events`).

### Correções já implementadas e publicadas no código + Supabase
1. **Resolução multi-moeda de preços** ([resolve-stripe-price.ts](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/src/lib/billing/resolve-stripe-price.ts)):
   - Suporte a `BRL`, `EUR` e `USD` e intervalos `monthly`, `annual` e `biennial`.
   - Busca em `plans.limits.stripe_prices` (aninhado por moeda ou flat), `plans.provider_ids.stripe` e variáveis de ambiente (`STRIPE_PRICE_<PLANO>_<MOEDA>_<INTERVALO>`).
   - Ignora automaticamente qualquer valor contendo `placeholder`.
2. **Checkout corrigido** ([checkout/route.ts](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/src/app/api/billing/checkout/route.ts)):
   - Removido `currency` no topo de `stripe.checkout.sessions.create` quando um `price` ID é enviado (evita erro de divergência de moeda entre `BRL`/`EUR`/`USD`).
   - Métodos de pagamento automáticos conforme ativados no Dashboard da Stripe (Cartão, Link, Pix/Boleto quando elegíveis).
   - Inclui `tenant_id` em `metadata` e `subscription_data.metadata` e grava `provider: "stripe"` e `tenant_id` em `subscriptions`.
3. **Webhook Next.js + Edge Function `stripe-n8n-sync` corrigidos e implantados:**
   - [src/app/api/webhooks/stripe/route.ts](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/src/app/api/webhooks/stripe/route.ts) e [supabase/functions/stripe-n8n-sync/handlers.ts](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/supabase/functions/stripe-n8n-sync/handlers.ts) (já implantada no projeto `bwcqmxqgentyrrgkpbfo`).
   - Corrigida condição de corrida (`customer.subscription.created` / `invoice.paid` chegando antes de `checkout.session.completed`) via `upsert` e fallback por `organization_id` / `stripe_customer_id`.
   - Sincroniza `subscriptions.tenant_id`, `tenants.plano` (ex.: `starter`, `professional`, `business`), `tenants.ia_ativa`, `organizations.is_active` / `plan_status`, `profiles.is_active` / `plan_status` e `refresh_workspace_entitlements`.
   - Suporte ao adicional `leads_500` também via n8n.

---

## 2. Auditoria de Segurança e Isolamento Multi-Tenant

### Banco de Dados (Supabase PostgreSQL)
- **RLS ativo:** todas as tabelas de `public` têm `rowsecurity = true`.
- **Advisors de Segurança (`get_advisors`):** **0 erros críticos (`ERROR`/`CRITICAL`)**.
- **Funções `admin_*` (`SECURITY DEFINER`):** verificado via catálogo (`pg_proc`) que **todas as 6 funções `admin_*` validam `is_super_admin` / staff internamente**.
- **Recomendação manual (1 clique no Supabase):** ativar **Leaked Password Protection** (`Auth > Security > Password Protection`, integração HaveIBeenPwned), sinalizado como aviso `WARN` pelo advisor.

### APIs e Isolamento Multi-Tenant (Correções Aplicadas)
| Área | Risco encontrado | Correção aplicada |
|---|---|---|
| `GET /api/inbox/avatar/[contactId]` | Fetch externo de `avatar_url` sem bloqueio de IPs privados/loopback nem timeout (risco de SSRF) | Criado [safe-media-url.ts](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/src/lib/security/safe-media-url.ts) (HTTPS obrigatório, bloqueia `localhost`, `.internal`, `.local`, credenciais em URL e IPs IPv4/IPv6 literais) + timeout de 6s + limite de 5 MB. |
| `PATCH/DELETE /api/team/members` | `team_ids` inseridos em `team_members` sem validar se cada `team_id` pertencia ao `tenant_id` (risco cross-tenant/IDOR) + ausência de CSRF/rate limit | Validação estrita de propriedade de cada `team_id` em `teams` antes da escrita (rejeita `403` se houver equipe de outro workspace) + `verifyCsrfOrigin` + rate limit (`40/min`). |
| `POST/DELETE /api/team/invite` | Ausência de CSRF/rate limit e validação explícita de `team_ids` antes da inserção | Validação de propriedade de `team_ids` no `tenant_id` (`403`), `verifyCsrfOrigin` e rate limit (`25/min`). |
| `POST /api/team/invite/accept` | Defesa em profundidade ao gravar `invite.team_ids` | Filtra `team_ids` contra `teams` do próprio `tenant_id` antes do `upsert`. |
| `POST /api/flows/execute` | Sem CSRF, rate limit nem checagem de `tenant_access` no disparo de inatividade | Adicionados `verifyCsrfOrigin`, rate limit (`15/min`), checagem de `tenant_access != "bloqueado"` e timeout de 8s para WAHA. |
| `POST /api/inbox/send-media` | Sem CSRF/rate limit; timeout WAHA longo | Adicionados `verifyCsrfOrigin`, rate limit (`30/min`) e timeout de 15s. |
| `POST/PATCH /api/agenda/appointments` e `POST /api/agenda/appointments/sync` | Rotas de escrita/sincronização sem CSRF/rate limit para sessões de navegador | Adicionados `verifyCsrfOrigin` (preservando chamadas internas Bearer service-role do `n8n-crm-bridge`) e rate limits (`40/min` e `10/min`). |
| `POST /api/privacy/delete` | Sem rate limit dedicado | Adicionado rate limit (`3/hora` por organização). |

### Agentes de IA & Assistente Flowik (Zero Vazamento)
- **`n8n-crm-bridge` (WhatsApp IA):** resolve o `tenant_id` exclusivamente pelo `whatsapp_sessions.waha_session_name` (único por workspace) e escopa todas as consultas/escritas por `tenant_id`.
- **`crm-ai-assistant` (Assistente Flowik):** usa `userClient` (RLS) + `.eq("tenant_id", tenantId)` + `is_member(tenantId)` + aprovação obrigatória (`Permitir` / `Não quero`) antes de qualquer alteração no CRM + cotas semanais por plano.

---

## 3. Performance e Escala para Múltiplos Usuários

### Banco de Dados (Migration `202612220008_scale_indexes_and_billing_readiness.sql`)
Aplicados **11 índices compostos multi-tenant** no Supabase:
- `idx_activities_tenant_completed_created` (`activities`: badge lateral e fila)
- `idx_appointments_tenant_status_inicio` e `idx_appointments_tenant_unsynced_google` (`appointments`: agenda + sync Google Calendar)
- `idx_messages_tenant_direcao_criado` (`messages`: dashboard e inbox)
- `idx_automation_flows_tenant_ativo_gatilho` (`automation_flows`: gatilhos de entrada)
- `idx_products_tenant_ativo_criado` (`products`: catálogo da IA)
- `idx_ai_agents_tenant_ativo_criado` (`ai_agents`: resolução rápida no webhook)
- `idx_agent_knowledge_tenant_agent` e `idx_agent_skills_tenant_agent` (`agent_knowledge`, `agent_skills`)
- `idx_subscriptions_tenant_id` e `idx_subscriptions_stripe_sub_id` (`subscriptions`: webhooks e quotas)

### CRM SPA (`CRM - FLOWIK Automation/frontend/vite.config.ts`)
Code splitting com `manualChunks` no Vite/Rolldown:
- **Chunk principal `index-*.js`:** reduzido de **~816 kB para 163.87 kB (gzip: 43.47 kB)** (**−80%** no entry bundle inicial!).
- Chunks de vendor cacheados independentemente entre deploys:
  - `vendor-icons`: 29.86 kB (gzip: 10.18 kB)
  - `vendor-dnd`: 40.99 kB (gzip: 13.46 kB)
  - `vendor-motion`: 150.40 kB (gzip: 52.56 kB)
  - `vendor-supabase`: 233.91 kB (gzip: 61.65 kB)
  - `vendor-react`: 245.75 kB (gzip: 78.43 kB)
  - `vendor-charts`: 427.70 kB (gzip: 121.92 kB)

### Next.js, Edge Caching & Landing Page
- [next.config.ts](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/next.config.ts): `poweredByHeader: false`, `compress: true` e `Cache-Control: public, max-age=31536000, immutable` para `/crm/assets/:path*`.
- [src/app/layout.tsx](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/src/app/layout.tsx): canônico corrigido para `https://flowik.online` e `preload: false` em fontes secundárias (`Instrument Serif`, `Syne`, `JetBrains Mono`).
- [src/app/page.tsx](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/src/app/page.tsx): seções abaixo da dobra carregadas com `next/dynamic` (SSR mantido para SEO) e JSON-LD atualizado sem menções antigas a SMS/Voz IA.

---

## 4. Conformidade Legal e Termos (Pronto para Publicação)

- [src/app/terms/page.tsx](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/src/app/terms/page.tsx): reescrito em PT-BR com 3 dias de teste grátis, renovação/cancelamento, direito de arrependimento (7 dias — CDC art. 49), aviso de risco da conexão WhatsApp via QR Code, supervisão humana sobre IA, propriedade de dados, limitação de responsabilidade e contato oficial (`support@flowik.online` / `+55 41 9885-0821`).
- [src/app/privacy/page.tsx](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/src/app/privacy/page.tsx): reescrito em PT-BR aderente à **LGPD (Lei nº 13.709/2018)**, definindo papéis (Controlador/Operadora), bases legais, RLS + AES-256-GCM, suboperadores (Supabase, Cloudflare, Stripe, Resend, Google APIs, LLMs), retenção/descarte, direitos do art. 18 e canal do Encarregado (`support@flowik.online`).
- [src/app/privacidade-extensoes/page.tsx](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/src/app/privacidade-extensoes/page.tsx): removidos caminhos internos de build (`extensions/.../dist`).

*(Recomendação final pré-escala: submeter os Termos e Política a revisão jurídica formal com o CNPJ/razão social da empresa.)*

---

## 5. Validação Executada

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | Passou (0 erros) |
| `npm test` (Vitest) | **54/54 arquivos · 287/287 testes passaram** (incluindo [prelaunch-billing-security.test.ts](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/tests/prelaunch-billing-security.test.ts)) |
| Build SPA CRM (`vite build` → `public/crm/`) | Passou em 43.83s (zero warnings de chunk) |
| Build Next.js (`next build`, Turbopack) | Passou (82/82 rotas geradas) |
| Deploy Edge Function `stripe-n8n-sync` | Implantada em `bwcqmxqgentyrrgkpbfo` (`--no-verify-jwt`) |
| Migration `scale_indexes_and_billing_readiness` | Aplicada com sucesso no Supabase |

---

## 6. Próximos Passos Manuais Rápidos
1. **Autorizar Stripe Sandbox via MCP:** clique em `https://access.stripe.com/mcp/oauth2/authorize/sessions/oases_VnqiHUFEGBdXvm` e me avise (*"autorizado"*) para eu buscar os 15 Price IDs de teste, gravá-los no banco e criar o webhook Sandbox automaticamente.
2. **Corrigir `Business Anual - EUR` na Stripe:** alterar o intervalo de **`Por mês`** para **`Por ano`**.
3. **Ativar Leaked Password Protection no Supabase:** `Authentication > Security > Password Protection`.
4. **Otimização futura opcional:** consolidar políticas RLS permissivas duplicadas (`multiple_permissive_policies` — aviso `WARN` sem impacto de segurança) e ajustar `auth_rls_initplan` em `public.user_sessions` (`(select auth.uid())`).
