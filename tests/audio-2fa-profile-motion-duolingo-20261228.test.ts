import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("2026-12-28 Audio AI, Login Badge, 2FA Reset, Profile/Sessions, Sidebar, Motion & Duolingo Associados", () => {
  it("shows last-used login badge and removes Supabase Auth footer text", () => {
    const authCard = read("src/components/auth/AuthCard.tsx");
    const crmLogin = read("CRM - FLOWIK Automation/frontend/src/pages/LoginPage.tsx");

    expect(authCard).toContain("flowik_last_login_method");
    expect(authCard).toContain("Último login usado");
    expect(authCard).not.toContain("dict.auth.securityNote");
    expect(crmLogin).not.toContain("Supabase Auth • Multi-Tenant");
  });

  it("supports Super Admin 2FA reset and inline 2FA management for all users including team members", () => {
    const route = read("src/app/api/admin/users/reset-2fa/route.ts");
    const adminPage = read("CRM - FLOWIK Automation/frontend/src/pages/AdminPage.tsx");
    const adminPanel = read("CRM - FLOWIK Automation/frontend/src/components/admin/AdminReset2faPanel.tsx");
    const seguranca = read("CRM - FLOWIK Automation/frontend/src/pages/SegurancaPage.tsx");

    expect(route).toContain("is_super_admin");
    expect(route).toContain("admin.auth.admin.mfa.deleteFactor");
    expect(adminPage).toContain("AdminReset2faPanel");
    expect(adminPage).toContain("Reset 2FA");
    expect(adminPanel).toContain("/api/admin/users/reset-2fa");
    expect(seguranca).toContain("Desligar 2FA");
    expect(seguranca).toContain("mfa.enroll");
    expect(seguranca).toContain("mfa.unenroll");
  });

  it("refreshes profile on save and tracks real active device sessions", () => {
    const usuario = read("CRM - FLOWIK Automation/frontend/src/pages/UsuarioPage.tsx");
    const sessionsRoute = read("src/app/api/security/sessions/route.ts");

    expect(usuario).toContain("refreshProfile");
    expect(usuario).toContain("await refreshProfile()");
    expect(usuario).toContain(".min(10,");
    expect(sessionsRoute).toContain("describeDevice");
    expect(sessionsRoute).toContain("isCurrent");
    expect(sessionsRoute).toContain('scope: "others"');
  });

  it("applies exact sidebar menu ordering and renames Assistente to Flowy AI", () => {
    const nav = read("CRM - FLOWIK Automation/frontend/src/config/navigation.ts");
    const appLayout = read("CRM - FLOWIK Automation/frontend/src/components/layout/AppLayout.tsx");

    expect(nav).toContain("label: 'Flowy AI'");
    expect(appLayout).toContain("flowik:sidebar-order-v2:");

    const idxOfertas = nav.indexOf("slug: 'ofertas'");
    const idxAssistente = nav.indexOf("slug: 'assistente'");
    const idxIntegracoes = nav.indexOf("slug: 'integracoes'");
    const idxGmn = nav.indexOf("slug: 'google-meu-negocio'");
    const idxAssociados = nav.indexOf("slug: 'associados'");
    const idxEquipe = nav.indexOf("slug: 'equipe'");
    const idxConsumo = nav.indexOf("slug: 'consumo'");

    expect(idxOfertas).toBeLessThan(idxAssistente);
    expect(idxIntegracoes).toBeLessThan(idxGmn);
    expect(idxGmn).toBeLessThan(idxAssociados);
    expect(idxEquipe).toBeLessThan(idxConsumo);
  });

  it("enlarges Inbox channel avatar badges and adds global tactile CRM motion primitives", () => {
    const inbox = read("CRM - FLOWIK Automation/frontend/src/pages/InboxPage.tsx");
    const indexCss = read("CRM - FLOWIK Automation/frontend/src/index.css");
    const fintech = read("CRM - FLOWIK Automation/frontend/src/components/ui/fintech.tsx");
    const motion = read("CRM - FLOWIK Automation/frontend/src/components/ui/MotionPrimitives.tsx");

    expect(inbox).toContain("w-5 h-5 rounded-full");
    expect(inbox).toContain("crm-elastic-scroll");
    expect(indexCss).toContain("crm-btn-pulse");
    expect(indexCss).toContain("crm-card-expand");
    expect(indexCss).toContain("crm-img-reveal");
    expect(indexCss).toContain("crm-elastic-scroll");
    expect(fintech).toContain("crm-btn-pulse");
    expect(motion).toContain("MorphIcon");
    expect(motion).toContain("RevealImage");
  });

  it("scopes Duolingo gamified playbook, XP quests, sales ideas and VIP influencer CTA strictly to AssociadosPage", () => {
    const playbook = read(
      "CRM - FLOWIK Automation/frontend/src/components/affiliates/AssociadosDuolingoPlaybook.tsx"
    );
    const associados = read("CRM - FLOWIK Automation/frontend/src/pages/AssociadosPage.tsx");

    expect(playbook).toContain("#367F00");
    expect(playbook).toContain("#58CC02");
    expect(playbook).toContain("Como ganhar dinheiro em 4 passos");
    expect(playbook).toContain("Missões de Divulgação (XP)");
    expect(playbook).toContain("Ideias para vender e anunciar nas redes");
    expect(playbook).toContain("Seja nosso Influenciador e Representante Flowik");
    expect(playbook).toContain("5541987850821");
    expect(associados).toContain("AssociadosDuolingoPlaybook");
    expect(associados).toContain("getStoredQuestXp");
  });
});
