# OWASP Compliance Checklist — FLOWIK CRM

Status legend:
- **Atendido**: Implemented and verified in code / database / automated tests.
- **Pendente (Manual / Painel)**: Code hooks ready; requires manual credential or dashboard toggle in external panel (see final checklist).

## 1. OWASP ASVS Level 2 (Selected Core Controls)
| ID | Control | Status | Evidence |
|---|---|---|---|
| V2.1 | Passwords >= 12 chars, breached password check, no weak composition rules | **Atendido** (código) / **Pendente (Painel)** HIBP toggle | `validateStrongPassword`, Supabase Security Advisor `auth_leaked_password_protection` |
| V2.7/V2.8 | TOTP MFA (`aal2`) enforced for privileged accounts + reauth for sensitive actions | **Atendido** (com flag estrita configurável) | `config/access.ts`, `authorize.ts`, `staff-auth.ts`, `session.ts` |
| V3.2/V3.3 | Short session lifetime, 30m idle + 12h max, revoke all sessions, `httpOnly`/SameSite | **Atendido** | `session.ts`, `/api/security/sessions`, Supabase SSR cookies |
| V4.1/V4.2 | Default-deny RBAC & multi-tenant RLS on all tables + anti-IDOR | **Atendido** | `config/access.ts`, `202612150001`–`0005`, `authorize.ts` |
| V5.1/V5.2 | Strict schema validation (`zod`), HTML XSS sanitization, magic-byte file verification | **Atendido** | `src/lib/security/validation.ts` |
| V6.2 | Field-level AES-256-GCM envelope encryption + key rotation + blind HMAC indexes | **Atendido** | `src/lib/security/crypto.ts` |
| V7.1/V7.2 | Append-only structured audit trail with `request_id` and secret redaction | **Atendido** | `security_events` + triggers, `audit.ts`, `redactSecrets` |
| V13.2/V14.4 | CSP with per-request nonce, HSTS, `frame-ancestors 'none'`, CSRF Origin validation | **Atendido** | `src/proxy.ts` |

## 2. OWASP Top 10 (2021)
| Category | Status | Control Summary |
|---|---|---|
| A01 Broken Access Control | **Atendido** | Default-deny `config/access.ts`, Postgres RLS on all tables, anti-IDOR membership match, `REVOKE EXECUTE` on `admin_*` & triggers |
| A02 Cryptographic Failures | **Atendido** | TLS 1.2+, AES-256-GCM envelope encryption (`kid` rotation), SHA-256 API keys, no localStorage tokens |
| A03 Injection | **Atendido** | Parameterized Supabase queries, strict `zod` schemas, `sanitizeHtmlServer`, `assertSafeExternalUrl` SSRF guard |
| A04 Insecure Design | **Atendido** | Atomic `FOR UPDATE` AI credit locking + idempotency keys, read-only expired trial containment |
| A05 Security Misconfiguration | **Atendido** | `proxy.ts` CSP/HSTS/CORS, VPS UFW/fail2ban/Caddy hardening, deny-all internal RLS policies |
| A06 Vulnerable Components | **Atendido** (CI pronto) | `package-lock.json`, `.github/workflows/security-ci.yml` (`npm audit`, OSV, Dependabot, Renovate 14d age) |
| A07 Identification & Auth Failures | **Atendido** / **Pendente (Painel)** Turnstile & HIBP keys | Sliding-window rate limit, progressive lockout, Turnstile verifier, MFA `aal2` |
| A08 Software & Data Integrity | **Atendido** | Stripe & WAHA HMAC + 300s replay verification, immutable append-only logs, `npm ci --ignore-scripts` |
| A09 Logging & Monitoring | **Atendido** / **Pendente (Painel)** Sentry DSN | `security_events`, `emitSecurityEvent`, `dispatchSecurityAlert` -> n8n |
| A10 SSRF | **Atendido** | `assertSafeExternalUrl` + strict relative path validation in `/api/automations/dispatch` |

## 3. OWASP Top 10 for LLM Applications
| Risk | Status | Mitigation in FLOWIK CRM |
|---|---|---|
| LLM01 Prompt Injection | **Atendido** | `buildIsolatedAgentPrompt` wraps untrusted lead data in `<untrusted_lead_input>`, filters override directives, pins `TENANT_SCOPE` |
| LLM02 Insecure Output Handling | **Atendido** | `validateAgentOutput` + `sanitizeHtmlServer` block secret leaks and unsafe HTML |
| LLM06 Sensitive Information Disclosure | **Atendido** | Zero env/secrets injected into prompts, tenant scope lock, `opt_out_model_training` default true |
| LLM07 Insecure Plugin/Tool Design | **Atendido** | Explicit `ALLOWED_TOOLS` allowlist per tenant & plan gating in `/api/automations/dispatch` |
| LLM04 Model Denial of Service / Cost Spike | **Atendido** | Atomic credit metering (`reserve_and_debit_ai_credits`), monthly budget cap, circuit breaker, kill switch |
| LLM09 Overreliance | **Atendido** | Confidence/quota fallback (`handoff_to_human`), configurable AI disclosure notice |
