import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = path.resolve(__dirname, "../supabase/migrations");

describe("Database Migrations & Backup Verification Integrity", () => {
  it("enforces RLS, append-only triggers, row locks, and RPC revocations across 20261215 migrations", () => {
    const m1 = fs.readFileSync(
      path.join(MIGRATIONS_DIR, "202612150001_entitlements_plans_roles.sql"),
      "utf8"
    );
    const m2 = fs.readFileSync(
      path.join(MIGRATIONS_DIR, "202612150002_usage_audit_staff_sessions.sql"),
      "utf8"
    );
    const m3 = fs.readFileSync(
      path.join(MIGRATIONS_DIR, "202612150003_queues_partitions_privacy_rls.sql"),
      "utf8"
    );
    const m4 = fs.readFileSync(
      path.join(MIGRATIONS_DIR, "202612150004_rpcs_quotas_hardening.sql"),
      "utf8"
    );
    const m5 = fs.readFileSync(
      path.join(MIGRATIONS_DIR, "202612150005_advisor_trigger_partition_hardening.sql"),
      "utf8"
    );

    expect(m1).toContain("enable row level security");
    expect(m1).toContain("create table if not exists public.plan_features");
    expect(m1).toContain("create table if not exists public.workspace_entitlements");

    expect(m2).toContain("prevent_append_only_mutation");
    expect(m2).toContain("revoke update, delete on table public.usage_events from public, anon, authenticated");
    expect(m2).toContain("revoke update, delete on table public.security_events from public, anon, authenticated");
    expect(m2).toContain("revoke all on table public.staff_users from public, anon, authenticated");

    expect(m3).toContain("partition by range (created_at)");
    expect(m3).toContain("webhook_ingestion_queue");
    expect(m3).toContain("webhook_dead_letter_queue");
    expect(m3).toContain("'workspace-uploads'");

    expect(m4).toContain("reserve_and_debit_ai_credits");
    expect(m4).toContain("for update");
    expect(m4).toContain("revoke all on function");
    expect(m4).toContain("admin_update_tenant");

    expect(m5).toContain("enforce_workspace_lead_limit");
    expect(m5).toContain("messages_monthly_2026_12");
  });

  it("includes encrypted backup and quarterly restore verification scripts", () => {
    const root = path.resolve(__dirname, "..");
    const backupScript = fs.readFileSync(
      path.join(root, "infra/vps/backup-encrypted.sh"),
      "utf8"
    );
    const restoreScript = fs.readFileSync(
      path.join(root, "scripts/verify-backup-restore.sh"),
      "utf8"
    );

    expect(backupScript).toContain("pg_dump");
    expect(backupScript).toContain("openssl enc -aes-256-cbc -pbkdf2");
    expect(restoreScript).toContain("pg_restore");
    expect(restoreScript).toContain("public.plan_features");
  });
});
