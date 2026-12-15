# Security Policy & Architecture — FLOWIK CRM

## 1. Architecture Overview
- **Frontend & APIs:** Next.js 16 (App Router, TypeScript) hosted on Vercel with strict `src/proxy.ts` security headers (per-request CSP nonce, HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) and `zod` input validation.
- **Database & Auth:** Supabase Postgres with Row Level Security (RLS) enabled on every table, Supavisor connection pooling, monthly range-partitioned `messages_monthly`, and Supabase Auth (`aal2` TOTP MFA required for privileged actions).
- **Cryptography:** Envelope encryption (AES-256-GCM with per-record DEKs and dual-key KEK rotation `k1`/`k0`) for sensitive secrets/PII, plus HMAC-SHA256 blind indexes for searchable encrypted attributes. Customer API keys are stored strictly as SHA-256 hashes with visible prefix (`flwk_live_...`).
- **Automation & Messaging:** n8n workflows and WAHA (WhatsApp) running on an isolated VPS behind Caddy TLS 1.2+, UFW firewall, fail2ban, SSH key-only access, private network ACL for WAHA, and HMAC-SHA256 webhook verification.

## 2. Subprocessors & Data Flows
| Subprocessor | Purpose | Location / Scope |
|---|---|---|
| **Supabase (AWS)** | Postgres DB, Auth, Private Storage, Realtime | Multi-tenant isolated per `organization_id` |
| **Vercel** | Application hosting & serverless edge execution | App routes & SSR |
| **Stripe** | Billing, checkout, invoices, subscription lifecycle | Customer ID & plan metadata only |
| **Upstash Redis** | Sliding-window rate limiting & anti-abuse counters | Ephemeral hashed identifiers |
| **Cloudflare Turnstile** | Anti-bot verification on auth forms | Challenge tokens only |
| **LLM Providers (OpenAI / Anthropic / Google)** | Lead qualification & CRM assistant | Opt-out of model training enabled; no secrets injected |
| **Sentry** | Error & latency telemetry | Redacted stack traces (zero PII payloads) |
| **Private VPS (n8n + WAHA)** | Workflow orchestration & WhatsApp gateway | Encrypted credentials per tenant |

## 3. Data Retention & Privacy (LGPD / RGPD)
- **Workspace Retention:** Configurable (`workspace_privacy_settings.retention_days`, default 365 days).
- **Security Audit Logs (`security_events`):** Append-only, retained for 12 months (`retain_until`).
- **Data Subject Rights:** Workspace Owners can export all workspace records in JSON (`POST /api/privacy/export`) or request verified erasure (`POST /api/privacy/delete`).
- **AI Transparency:** Configurable AI disclosure notice enabled by default (`Você está falando com a assistente de IA da Flowik.`). Model training opt-out is enabled by default.

## 4. Vulnerability Disclosure
Report suspected vulnerabilities privately to `security@flowik.com` with reproduction details. Critical reports are triaged within 4 business hours under Priority SLA.
