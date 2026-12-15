# Incident Response Runbook — FLOWIK CRM

## 1. Severity Classification & SLAs
- **SEV-1 (Critical):** Active tenant isolation breach, leaked key/credential, unauthorized `service_role` exposure, ransomware/VPS compromise, widespread outage. **Acknowledgement: 15 min | Containment: < 1 hour.**
- **SEV-2 (High):** Mass credential stuffing, Stripe/WAHA webhook forgery attempts, LLM runaway spend, WAHA cluster drop. **Acknowledgement: 30 min.**
- **SEV-3 (Medium):** Elevated `401`/`403`/`429` spikes confined to single workspace, single n8n queue backlog.

## 2. Step-by-Step Response Lifecycle

### Phase 1: Detect
- Sources: Sentry error/latency alerts, `N8N_ALERT_WEBHOOK_URL` critical alerts (`security_events` severity=`critical`), Supabase Security Advisors, `/api/health` uptime monitor.
- Query recent critical audit logs:
  ```sql
  select created_at, organization_id, event_type, actor_type, resource, metadata
  from public.security_events
  where severity in ('warning', 'critical')
  order by created_at desc
  limit 100;
  ```

### Phase 2: Contain
- **Compromised User/Session:** Call `DELETE /api/security/sessions` (`revokeAll: true`) or ban user in Supabase Auth.
- **Compromised Workspace API Key:** `UPDATE public.workspace_api_keys SET revoked_at = now() WHERE id = '<id>';`
- **Compromised LLM Provider Key / Spend Anomaly:** Set Vercel env `LLM_KILL_SWITCH_<PROVIDER>=true` (or `LLM_GLOBAL_KILL_SWITCH=true`) to trigger immediate router failover/halt, then rotate `PRIMARY`/`SECONDARY` keys.
- **Compromised WAHA/n8n Node:** Isolate port 3001/5678 via `ufw deny`, rotate `WAHA_API_KEY` and `WAHA_WEBHOOK_HMAC_SECRET`.

### Phase 3: Assess & Preserve Evidence
- Never delete or update rows in `security_events` or `usage_events` (strictly append-only).
- Capture `request_id` correlations from Vercel logs and `webhook_dead_letter_queue`.

### Phase 4: Legal & Customer Notification
When personal data is confirmed or reasonably suspected to have been affected:
1. **Affected Tenants / Customers:** Notify within **48 hours** (contractual SLA) with scope, impacted records, and mitigation actions.
2. **ANPD (Brazil — LGPD Art. 48):** Communicate incident to ANPD and data subjects within **3 business days** (Resolução CD/ANPD nº 15/2024).
3. **European Supervisory Authority (GDPR Art. 33):** Notify within **72 hours** of becoming aware.

### Phase 5: Remediate & Post-Mortem
- Apply code/SQL fix, rotate affected secrets (`FLOWIK_ENCRYPTION_MASTER_KEY` rotation via `kid` + `reencryptField`), verify regression tests in `tests/`.
- Complete blameless post-mortem within 5 business days with preventive action items.
