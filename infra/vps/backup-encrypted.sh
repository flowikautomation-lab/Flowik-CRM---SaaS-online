#!/usr/bin/env bash
set -euo pipefail

# FLOWIK CRM — Weekly Encrypted Off-Provider Backup (Supabase Postgres + n8n + WAHA sessions)
# Required env: SUPABASE_DB_URL, BACKUP_ENCRYPTION_PASSPHRASE, RCLONE_REMOTE (e.g. s3-offsite:flowik-backups)

TIMESTAMP=$(date -u +"%Y%m%dT%H%M%SZ")
WORKDIR="/var/backups/flowik-${TIMESTAMP}"
mkdir -p "${WORKDIR}"
trap 'rm -rf "${WORKDIR}"' EXIT

echo "[1/4] Dumping Postgres schema + tenant data..."
pg_dump "${SUPABASE_DB_URL:?SUPABASE_DB_URL required}" --format=custom --no-owner --file="${WORKDIR}/crm-db.dump"

echo "[2/4] Archiving n8n data & WAHA WhatsApp session volumes..."
tar -czf "${WORKDIR}/n8n-waha-volumes.tar.gz" -C /var/lib/docker/volumes n8n_data waha_sessions 2>/dev/null || true

echo "[3/4] Encrypting bundle with AES-256-CBC PBKDF2 + SHA-256 checksum..."
tar -cf - -C "${WORKDIR}" . | \
  openssl enc -aes-256-cbc -pbkdf2 -iter 250000 -salt -pass env:BACKUP_ENCRYPTION_PASSPHRASE \
  > "${WORKDIR}/flowik-backup-${TIMESTAMP}.tar.enc"

sha256sum "${WORKDIR}/flowik-backup-${TIMESTAMP}.tar.enc" > "${WORKDIR}/flowik-backup-${TIMESTAMP}.sha256"

echo "[4/4] Uploading off-provider copy to ${RCLONE_REMOTE:?RCLONE_REMOTE required}..."
rclone copy "${WORKDIR}/flowik-backup-${TIMESTAMP}.tar.enc" "${RCLONE_REMOTE}/weekly/"
rclone copy "${WORKDIR}/flowik-backup-${TIMESTAMP}.sha256" "${RCLONE_REMOTE}/weekly/"

echo "Encrypted off-provider backup completed: flowik-backup-${TIMESTAMP}.tar.enc"
