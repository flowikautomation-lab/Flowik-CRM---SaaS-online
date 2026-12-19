# WAHA Integration Notes (Phase 2)

Technical reference for Flowik CRM's managed QR WhatsApp integration (`HttpWahaAdapter`).

---

## 1. Test Server Probe (`https://waha.189-11-190-147.sslip.io`)

Probed on `2026-12-19` without credentials (`WAHA_API_KEY` not present in local `.env.local`):

| Endpoint | HTTP Status | Note |
|---|---|---|
| `GET /ping` | `200` | Server online, valid HTTPS, JSON `{"message":"pong"}` |
| `GET /api/version` | `401` | Protected by API key auth |
| `GET /api/server/version` | `401` | Protected by API key auth |
| `GET /api/server/status` | `401` | Protected by API key auth |
| `GET /dashboard` | `401` | Protected |
| `GET /api-json` | `401` | Protected |
| `GET /swagger-json` | `401` | Protected |

To confirm the exact running WAHA version, engine (`NOWEB` vs `WEBJS`), and tier (`CORE` vs `PLUS`) and exercise a full live lifecycle (`create -> QR PNG -> status -> logout -> stop -> delete`), configure `.env.local` and run:

```powershell
node scripts/verify-waha-live.mjs
```

Required variables in `.env.local` (never commit):

```env
WAHA_MODE=live
WAHA_BASE_URL=https://waha.189-11-190-147.sslip.io
WAHA_API_KEY=<your-waha-api-key>
WAHA_WEBHOOK_HMAC_SECRET=<your-waha-webhook-hmac-secret>
NEXT_PUBLIC_APP_URL=https://app.flowik.online
```

> Use `https://waha.flowik.online` in production (with optional `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET`).

---

## 2. Endpoints Used by `HttpWahaAdapter`

Implemented in [waha-adapter.ts](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/src/lib/whatsapp/waha-adapter.ts):

- **Server version:** `GET /api/server/version` (fallback `GET /api/version` on `404`).
- **Create & start session (NOWEB + webhook HMAC + retries):**
  - Primary: `POST /api/sessions` with `{ name, start: true, config: { noweb: { store: { enabled: true, fullSync: false } }, webhooks: [{ url, events: ["message", "session.status"], hmac: { key }, retries: { policy: "exponential", delaySeconds: 2, attempts: 5 } }] } }`.
  - If `409` or `422 already exists`: `PUT /api/sessions/{session}` (best-effort config update) → `POST /api/sessions/{session}/start` → `GET /api/sessions/{session}`.
  - Legacy fallback (`404`/`405`): `POST /api/sessions/start` with `{ name, config }`.
- **Fetch QR image:** `GET /api/{session}/auth/qr?format=image` with `Accept: image/png` (supports both raw PNG binary and JSON `{ mimetype, data }` base64; verifies PNG magic bytes `89 50 4E 47 0D 0A 1A 0A` and minimum size).
- **Session status:** `GET /api/sessions/{session}`.
- **Clean disconnect teardown:** `POST /api/sessions/{session}/logout` → `POST /api/sessions/{session}/stop` → `DELETE /api/sessions/{session}`.

Security guards enforced on every outbound request:
- `assertPinnedWahaUrl()` ensures requests never leave `WAHA_BASE_URL` origin.
- `redirect: "error"` blocks cross-host/internal redirect SSRF.
- `cache: "no-store"` and `AbortSignal.timeout(12_000)`.
- `X-Api-Key` and optional Cloudflare Access service-token headers injected server-side only.
- Fail-closed if `WAHA_API_KEY` or `WAHA_WEBHOOK_HMAC_SECRET` is missing in `live` mode.

---

## 3. WAHA Version & Tier Differences Handled

1. **WAHA 2025/2026 vs 2024.x:**
   - `POST /api/sessions` (`start: true`) is preferred; `404`/`405` falls back to `POST /api/sessions/start`.
   - `GET /api/server/version` is preferred; `404` falls back to `GET /api/version`.
   - QR endpoint handles both raw `image/png` binary and JSON base64 payloads.
2. **WAHA Core vs WAHA Plus:**
   - **WAHA Core** allows only **1 session** named `default`. Multi-tenant sessions (`ws_<uuid>`) require **WAHA Plus**.
   - When WAHA returns `422` referencing `core` or the `default` single-session limit, `HttpWahaAdapter` throws `WahaCapacityError`, which `POST /api/integrations/whatsapp/session` maps to `503 { status: "no_capacity", code: "no_capacity" }` with a generic PT-BR message.
3. **Webhook HMAC Headers:**
   - `POST /api/webhooks/waha` validates both native WAHA headers (`X-Webhook-Hmac` + `X-Webhook-Hmac-Algorithm`, default `sha512`) and custom `X-Waha-Signature` (`sha256`).
   - Inbound `message` events are forwarded asynchronously to n8n via [webhook-forwarder.ts](file:///c:/Users/Maria%20Rodrigues/Documents/SITE%20CRM%20Automations%20SaaS%20-%20FLOWIK/src/lib/whatsapp/webhook-forwarder.ts) using Next.js `after()` (HMAC-signed, SSRF-guarded, `4s` timeout).

---

## 4. Why Legacy Supabase Edge Functions Were Superseded

The existing Edge Functions in `bwcqmxqgentyrrgkpbfo` (`waha-connect`, `waha-qr`, `waha-logout`) remain untouched for backward compatibility during rollout, but they are **not** used by the new managed QR flow because:

| Legacy Edge Function | Security / Reliability Gap | New Next.js API Route |
|---|---|---|
| `waha-connect` | Accepts `waha_url` (`customWahaUrl`) from request body (SSRF); returns raw WAHA JSON; uses predictable `t_<tenant>` session name | `POST /api/integrations/whatsapp/session` pins host to `WAHA_BASE_URL`, ignores untrusted overrides, uses random `ws_<uuid>`, enforces risk ack + plan/global limits |
| `waha-qr` | Accepts `session_name` from client (IDOR risk); allows any `member`; returns base64 with wildcard CORS | `GET /api/integrations/whatsapp/qr` resolves session strictly from workspace DB (owner/admin only), dual rate limit, `Cache-Control: no-store` |
| `waha-logout` | Only calls `/logout` (leaves session & storage allocated on VPS); accepts client `session_name` | `POST /api/integrations/whatsapp/disconnect` executes `logout -> stop -> delete`, updates DB via least-privilege RPC, audits action |
