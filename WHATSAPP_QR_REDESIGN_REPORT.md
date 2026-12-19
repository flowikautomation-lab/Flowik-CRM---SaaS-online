# Relatório Final — Reformulação do Modal WhatsApp (QR Code Gerenciado)

Resumo completo das alterações entregues nas **Fases 1 a 4** para que o usuário final veja **apenas o QR code do WAHA auto-hospedado**, sem expor URL, sessão, API Key, webhook ou abas técnicas.

---

## 1. Arquivos Criados e Modificados

### Banco de dados (Fase 1)
- **Criado:** `supabase/migrations/202612190002_whatsapp_sessions_managed_qr.sql` *(aplicada pelo usuário em `bwcqmxqgentyrrgkpbfo`)* — colunas gerenciadas (`workspace_id`, `waha_session_name`, `connection_status`, `phone_last4`, `connected_at`, `last_seen_at`, `risk_ack_version`, `risk_ack_by`, `risk_ack_at`, `created_at`), trigger bidirecional de compatibilidade com o esquema legado, RLS restrita a `owner`/`admin`, revogação de escrita de `authenticated`, view `whatsapp_sessions_safe`, RPC `update_whatsapp_session_status` exclusiva de `service_role` e publicação Realtime.
- **Criado:** `supabase/migrations/rollbacks/202612190002_whatsapp_sessions_managed_qr.rollback.sql`.

### Backend, Segurança e Observabilidade (Fases 1, 2 e 4)
- **Modificado:** `config/access.ts` — adicionados `api:whatsapp:read` e `api:whatsapp:manage` (`owner`/`admin` apenas).
- **Modificado:** `src/lib/security/rate-limit.ts` — buckets `whatsapp_qr_burst` (`1/3s`), `whatsapp_qr_minute` (`10/min`), `whatsapp_session_mutate` (`6/min`), `whatsapp_status_read` (`60/min`) e `Cache-Control: no-store`.
- **Criado:** `src/lib/whatsapp/types.ts` — estados, DTO seguro, máscara `+55 ** *****-XXXX`, gerador `ws_<32hex>`, `NO_STORE_HEADERS`.
- **Criado:** `src/lib/whatsapp/waha-config.ts` — validação SSRF, pin de origem em `WAHA_BASE_URL`, `MAX_WAHA_SESSIONS`, headers Cloudflare Access.
- **Criado:** `src/lib/whatsapp/waha-adapter.ts` — `MockWahaAdapter` (PNG `256×256` em Node puro) e `HttpWahaAdapter` real (`NOWEB`, `store.enabled`, webhook HMAC + retry exponencial, fallback `409`/`422`/legado, `WahaCapacityError`, checagem de magic bytes PNG, `logout -> stop -> delete`, `redirect: "error"`, fail-closed sem chaves).
- **Criado:** `src/lib/whatsapp/session-service.ts` — schemas Zod (strip de overrides maliciosos), HMAC SHA-256/SHA-512 em tempo constante, bloqueio de segredos na URL, consultas parametrizadas (sem `.or()`).
- **Criado:** `src/lib/whatsapp/webhook-forwarder.ts` — encaminhamento assíncrono para n8n via `after()` com assinatura HMAC e timeout de `4s`.
- **Criado:** `src/lib/whatsapp/observability.ts` — detecção de pico de falhas de webhook (`waha_webhook_failure_spike`), `computeTimeToConnectMs` e agregador `computeWhatsAppMetrics` (taxa de sucesso, taxa de QR expirado, tempo médio e p95 até conectar).
- **Criados/Atualizados:**
  - `src/app/api/integrations/whatsapp/session/route.ts` (`POST`)
  - `src/app/api/integrations/whatsapp/qr/route.ts` (`GET`, rastreando `?reason=expired|refresh|manual|initial`)
  - `src/app/api/integrations/whatsapp/status/route.ts` (`GET`, lê apenas do banco)
  - `src/app/api/integrations/whatsapp/disconnect/route.ts` (`POST`, `logout -> stop -> delete` + auditoria)
  - `src/app/api/webhooks/waha/route.ts` (`POST`, alerta crítico em queda inesperada e em pico de falhas)
- **Modificado:** `.env.example` — documentadas variáveis server-only (`WAHA_MODE`, `WAHA_BASE_URL`, `MAX_WAHA_SESSIONS`, `WAHA_WEBHOOK_HMAC_SECRET`, `WAHA_API_KEY`, `N8N_WAHA_INBOUND_WEBHOOK_URL`, `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`).

### Frontend (Fases 3 e 4)
- **Criado:** `CRM - FLOWIK Automation/frontend/src/components/integrations/whatsapp-modal-state.ts`.
- **Criado:** `CRM - FLOWIK Automation/frontend/src/components/integrations/WhatsAppQrModal.tsx` — 6 estados, skeleton `288×288`, QR `256×256` em borda branca, renovação sem piscar com `reason=expired|manual`, Realtime + poll `4s`, `BroadcastChannel` (com guarda contra eco de estado `connected`), guarda anti-clique duplo, `aria-live="polite"`, focus trap + `Escape`, rodapé `API oficial da Meta · Em breve`.
- **Modificado:** `CRM - FLOWIK Automation/frontend/src/pages/IntegracoesPage.tsx` e `src/components/integrations/IntegrationsManager.tsx` — removidos URL da instância, Nome da sessão, API Key, URL de webhook e abas `WhatsApp (WAHA)` / `Cloud API (Meta)`.

### Scripts, Documentação e Testes
- **Criados:** `scripts/verify-waha-live.mjs`, `scripts/verify-waha-security.mjs`, `WAHA_INTEGRATION_NOTES.md`, `MANUAL_STEPS.md`, `WHATSAPP_QR_REDESIGN_REPORT.md`.
- **Criados:** `tests/whatsapp-managed-phase1.test.ts` (9 testes), `tests/whatsapp-waha-live-adapter.test.ts` (9 testes), `tests/whatsapp-modal-phase3.test.ts` (5 testes), `tests/whatsapp-security-observability-phase4.test.ts` (7 testes).

---

## 2. Matriz de Controles de Segurança Verificados

| Controle | Implementação | Status |
|---|---|---|
| Zero exposição ao browser | Nenhuma resposta ou DOM contém `WAHA_API_KEY`, `WAHA_BASE_URL` ou `ws_<uuid>` | Verificado (Vitest + Playwright) |
| Proteção SSRF | `WAHA_BASE_URL` fixo do ambiente + `assertPinnedWahaUrl` + `redirect: "error"` + overrides do body ignorados e auditados | Verificado |
| RBAC & Isolamento Multi-Tenant | Apenas `owner`/`admin` do workspace acessam as 4 rotas; RLS + IDOR cross-workspace bloqueados (`404`/`403`) | Verificado |
| Rate Limit & No-Cache | `1/3s` e `10/min` por usuário e workspace no QR; `Cache-Control: no-store` em todas as respostas | Verificado |
| Integridade de Webhook | Rejeita segredo na URL, valida replay (`300s`), HMAC SHA-256/SHA-512 em tempo constante, idempotência e alerta de pico (`5` falhas/5 min) | Verificado |
| Menor privilégio no banco | `authenticated` sem `INSERT/UPDATE/DELETE`; status atualizado só via RPC exclusiva de `service_role` | Verificado |
| Privacidade do QR | QR transmitido em memória (`no-store`), nunca salvo no banco ou em logs | Verificado |

---

## 3. Resultados de Verificação

- **TypeScript (`tsc --noEmit` raiz):** `exit 0` (sem erros).
- **Build Vite CRM (`tsc -b && vite build`):** `exit 0` (`CSS 57.81 kB`, `IntegracoesPage` compilado em `43.72s`).
- **Vitest completo:** **27/27 arquivos, 139/139 testes passaram**.
- **Playwright Fase 3 (6 estados + Dark/Light + `axe-core` WCAG 2.0/2.1 AA):** **0 violações** em todos os estados capturados, `qrSize: 256×256`, `disconnectCount: 1`, `pageErrors: []`.
- **Playwright Fase 4 (expiração automática + 2 abas + usuário sem permissão):** `ok: true`, `qrReasons: ["initial", "expired"]`, `twoTabSyncConnectedAndDisconnected: true`, `nonAdminControlsDisabled: true`, `zeroInfraLeakageBothTabs: true` *(capturou e corrigimos o bug real de eco do `BroadcastChannel` que fechava a confirmação de desconexão)*.
- **Postura externa do servidor de teste (`node scripts/verify-waha-security.mjs https://waha.189-11-190-147.sslip.io`):** **PASS** — HTTP→HTTPS `301`, `/ping` `200`, e `/api/version`, `/api/server/version`, `/api/sessions`, `/dashboard`, `/api-json`, `/swagger-json` todos em `401`.

---

## 4. Único Passo Manual Pendente (Produção / Número Real)

Siga o roteiro em `MANUAL_STEPS.md`:
1. Defina `WAHA_API_KEY` e `WAHA_WEBHOOK_HMAC_SECRET` no `.env.local` (teste) e rode `node scripts/verify-waha-live.mjs` para validar o ciclo autenticado real (`versão -> criar -> QR PNG -> status -> logout/stop/delete`).
2. Faça o teste ponta a ponta no modal `/crm/integracoes` com um número dedicado de teste.
3. Antes de ativar em produção (`https://waha.flowik.online`), conclua Cloudflare Tunnel + Access Service Token, firewall `ufw`, backup criptografado e monitor de saúde descritos em `MANUAL_STEPS.md`.
