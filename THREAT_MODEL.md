# Threat Model (STRIDE) — FLOWIK CRM Multi-Tenant SaaS

## 1. System Trust Boundaries
1. **Public Web & Auth Edge (`src/proxy.ts`)**: Untrusted browsers & bots hitting marketing pages, `/login`, `/signup`, `/api/*`, shielded by CSP with nonce, HSTS, CORS allowlist, CSRF Origin check, and Cloudflare Turnstile.
2. **Application & Entitlement Layer (`config/plans.ts`, `config/access.ts`, `authorizeWorkspaceRequest`)**: Authenticated customer requests bounded by `organization_id` membership, plan tier (`start`, `professional`, `business`), trial expiry, MFA (`aal2`), and recent reauthentication.
3. **Database & Storage Layer (Supabase Postgres + RLS + Vault)**: Multi-tenant row isolation (`is_org_member`, `has_org_role`), `FOR UPDATE` credit locking, immutable append-only audit logs (`security_events`, `usage_events`), private encrypted uploads (`workspace-uploads`).
4. **External Webhooks & Integrations (Stripe, WAHA, n8n)**: HMAC-SHA256 signature verification, 300s replay rejection, idempotent queue ingestion (`webhook_ingestion_queue` + DLQ), SSRF blocking on outbound URLs.
5. **LLM Agent Boundary (`llm-router.ts`, `validation.ts`)**: Untrusted WhatsApp lead inputs isolated in `<untrusted_lead_input>` tags, tool allowlisting, secret-leak output filtering, dual-key rotation, kill switches, and circuit breakers.
6. **Platform Staff Plane (`staff-auth.ts`)**: Strictly separated from tenant `organization_members`, requiring `staff_users` membership, mandatory `aal2` MFA, and time-boxed impersonation with justification.

## 2. STRIDE Analysis & Mitigations

| Category | Threat Scenario | Primary Control | Verification |
|---|---|---|---|
| **Spoofing** | Credential stuffing / session hijacking / fake Stripe or WAHA webhooks | Supabase Auth (bcrypt/Argon2id + HIBP), TOTP MFA (`aal2`), progressive account lockout, `httpOnly` Secure cookies, HMAC-SHA256 + 300s replay window | `tests/security-hardening.test.ts` |
| **Tampering** | Client-modified pricing/plan slug, double-spend credits under race condition, altering audit history | Authoritative `config/plans.ts` & DB `plans`, `reserve_and_debit_ai_credits` `FOR UPDATE` lock + `idempotency_key`, `prevent_append_only_mutation` triggers + REVOKE UPDATE/DELETE | `tests/tenant-isolation-credits.test.ts`, SQL migrations `202612150002`–`0005` |
| **Repudiation** | Denying data export, billing change, privilege change, or staff impersonation | Append-only `security_events` with `request_id`, `actor_user_id`, HMAC `ip_hash`, 12-month retention (`retain_until`) | `src/lib/security/audit.ts`, `/audit` |
| **Information Disclosure** | Cross-tenant IDOR, XSS, leaked secrets in prompts/logs, unencrypted session keys | Mandatory `tenant_id`/`organization_id` RLS + `authorizeWorkspaceRequest`, `redactSecrets`, AES-256-GCM envelope encryption + blind HMAC index, `validateAgentOutput`, gitleaks CI | `tests/tenant-isolation-credits.test.ts`, `.github/workflows/security-ci.yml` |
| **Denial of Service** | Noisy-neighbor lead/AI flood, brute-force auth, slow synchronous webhook processing | Upstash sliding-window rate limits (`429 Retry-After`), per-workspace concurrency caps, `<1s` WAHA webhook async queue + DLQ, circuit breakers | `src/lib/security/rate-limit.ts`, `tests/load/k6-flowik.js` |
| **Elevation of Privilege** | Start user calling Business `/audit`, member opening `/billing`, staff bypassing MFA, calling `admin_*` RPCs from browser | Default-deny `config/access.ts`, RBAC DB triggers (`enforce_workspace_seat_limit`), `REVOKE EXECUTE` on `admin_*` & triggers from `anon`/`authenticated`, isolated `staff-auth.ts` | `tests/access-matrix.test.ts`, Supabase Security Advisor |
