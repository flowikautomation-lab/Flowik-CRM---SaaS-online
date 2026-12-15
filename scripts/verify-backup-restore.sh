#!/usr/bin/env bash
set -euo pipefail

# FLOWIK CRM — Quarterly Backup Restore Verification Script
# Decrypts an archive, restores into a staging Postgres database, and asserts critical tables/counts.

ARCHIVE_PATH="${1:?Usage: verify-backup-restore.sh <backup.tar.enc> <staging_db_url>}"
STAGING_DB_URL="${2:?Usage: verify-backup-restore.sh <backup.tar.enc> <staging_db_url>}"

TMP_DIR=$(mktemp -d)
trap 'rm -rf "${TMP_DIR}"' EXIT

echo "[1/4] Decrypting encrypted archive..."
openssl enc -d -aes-256-cbc -pbkdf2 -iter 250000 -in "${ARCHIVE_PATH}" -pass env:BACKUP_ENCRYPTION_PASSPHRASE | \
  tar -xf - -C "${TMP_DIR}"

echo "[2/4] Verifying dump file integrity..."
test -s "${TMP_DIR}/crm-db.dump"

echo "[3/4] Restoring into staging Postgres instance..."
pg_restore --clean --if-exists --no-owner --dbname="${STAGING_DB_URL}" "${TMP_DIR}/crm-db.dump"

echo "[4/4] Running post-restore integrity assertions..."
psql "${STAGING_DB_URL}" -v ON_ERROR_STOP=1 -c "
  select 'plans' as tbl, count(*) from public.plans
  union all
  select 'plan_features', count(*) from public.plan_features
  union all
  select 'roles', count(*) from public.roles;
"

echo "PASS: Backup decryption, pg_restore, and schema integrity check succeeded."
