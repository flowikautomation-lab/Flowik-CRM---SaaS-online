# Disaster Recovery Runbook — FLOWIK CRM

## 1. Recovery Objectives
- **RPO (Recovery Point Objective):** **<= 15 minutes** (Supabase Point-in-Time Recovery / PITR continuous WAL archiving).
- **RTO (Recovery Time Objective):** **<= 4 hours** for full production restoration including Vercel + Supabase + VPS (n8n/WAHA).

## 2. Backup Inventory
1. **Supabase Managed PITR + Daily Snapshots:** Postgres database + private `workspace-uploads` Storage bucket.
2. **Weekly Encrypted Off-Provider Backup (`infra/vps/backup-encrypted.sh`):**
   - Full `pg_dump --format=custom` of Supabase Postgres
   - Archived Docker volumes `n8n_data` and `waha_sessions`
   - Encrypted via `AES-256-CBC` with PBKDF2 (250,000 iterations) + `.sha256` integrity digest, stored off-provider via `rclone`.

## 3. Recovery Procedure (RTO <= 4h)
1. Provision clean Supabase target project or execute Supabase Dashboard PITR restore to `<T - 1 minute>` prior to incident.
2. Verify schema migrations match `supabase/migrations/` (`202612060001` through `202612150005`).
3. If restoring from off-provider archive:
   ```bash
   export BACKUP_ENCRYPTION_PASSPHRASE="..."
   ./scripts/verify-backup-restore.sh flowik-backup-YYYYMMDD.tar.enc "$TARGET_DB_URL"
   ```
4. Reconcile `workspace_entitlements` cache cleanly:
   ```sql
   select public.refresh_workspace_entitlements(id) from public.organizations;
   ```
5. Restore VPS n8n/WAHA containers using `infra/vps/docker-compose.n8n-waha.yml`, reconnect WhatsApp sessions, and verify `GET /api/health`.

## 4. Quarterly Restore Drill Log
| Quarter | Operator | Archive Tested | RPO / RTO Observed | Result |
|---|---|---|---|---|
| 2026-Q4 | Engineering | Script & migration suite validated (`scripts/verify-backup-restore.sh`) | Ready for live staging run | Scheduled quarterly |
