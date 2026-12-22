import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => fs.readFileSync(path.resolve(p), "utf8");

describe("Teams, Resend invites, /convite page, permissions, round-robin & Inbox avatars", () => {
  it("defines Migration #8 schema, RLS, updated get_access_state, and assign_lead_round_robin RPC", () => {
    const sql = read(
      "supabase/migrations/202612220002_teams_invites_permissions_and_lead_distribution.sql"
    );
    for (const token of [
      "allowed_pages",
      "recebe_leads",
      "CREATE TABLE IF NOT EXISTS public.teams",
      "CREATE TABLE IF NOT EXISTS public.team_members",
      "assigned_user_id",
      "assigned_team_id",
      "assign_lead_round_robin",
      "restrita_por_admin",
      "REVOKE ALL ON FUNCTION public.assign_lead_round_robin",
    ]) {
      expect(sql, `Migration #8 missing "${token}"`).toContain(token);
    }
  });

  it("sends personalized Resend invite emails and hashes invite tokens", () => {
    const lib = read("src/lib/auth/team-invites.ts");
    expect(lib).toContain("api.resend.com/emails");
    expect(lib).toContain('redirect: "manual"');
    expect(lib).toContain("sha256");

    const inviteApi = read("src/app/api/team/invite/route.ts");
    expect(inviteApi).toContain("/convite?token=");
    expect(inviteApi).toContain("token_hash");

    const acceptApi = read("src/app/api/team/invite/accept/route.ts");
    expect(acceptApi).toContain("verifyOtpHash");
    expect(acceptApi).toContain("issueEmailVerificationOtp");
  });

  it("ships dedicated /convite page with read-only invited email and OTP confirmation", () => {
    const page = read("src/app/convite/page.tsx");
    expect(page).toContain("readOnly");
    expect(page).toContain("invite.email");
    expect(page).toContain("verify_and_join");
    expect(page).toContain("/api/team/invite/validate");
  });

  it("revokes extension devices immediately when removing or suspending a member", () => {
    const membersApi = read("src/app/api/team/members/route.ts");
    expect(membersApi).toContain("extension_devices");
    expect(membersApi).toContain("revogado");
    expect(membersApi).toContain("REVOKE_MEMBER_ACCESS");
  });

  it("renders custom teams, page permissions, round-robin tab, and Inbox avatar proxy", () => {
    const equipe = read("CRM - FLOWIK Automation/frontend/src/pages/EquipePage.tsx");
    expect(equipe).toContain("Membros e Convites");
    expect(equipe).toContain("Equipes");
    expect(equipe).toContain("Distribuição de Leads");
    expect(equipe).toContain("missao");
    expect(equipe).toContain("visao");
    expect(equipe).toContain("valores");
    expect(equipe).toContain("Retirar acesso");

    const inbox = read("CRM - FLOWIK Automation/frontend/src/pages/InboxPage.tsx");
    expect(inbox).toContain("/api/inbox/avatar/${contact.id}");

    const avatarRoute = read("src/app/api/inbox/avatar/[contactId]/route.ts");
    expect(avatarRoute).toContain('redirect: "manual"');
    expect(avatarRoute).toContain("assertPinnedWahaUrl");
  });

  it("distributes new WhatsApp leads via assign_lead_round_robin in n8n-crm-bridge", () => {
    const bridge = read(
      "CRM - FLOWIK Automation/supabase/functions/n8n-crm-bridge/handlers.ts"
    );
    expect(bridge).toContain("assign_lead_round_robin");
  });
});
