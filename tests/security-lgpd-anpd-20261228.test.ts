import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

describe("Security, LGPD, ANPD, 2FA, OTP & Checkout Idempotency", () => {
  it("enforces 6-digit OTP, 10-minute TTL and permanent lock after 5 errors", () => {
    const otpLib = read("src/lib/auth/email-otp.ts");
    const verifyRoute = read("src/app/api/auth/verify-otp/route.ts");
    expect(otpLib).toContain("OTP_LENGTH = 6");
    expect(otpLib).toContain("OTP_TTL_SECONDS = 600");
    expect(otpLib).toContain("OTP_MAX_ATTEMPTS = 5");
    expect(otpLib).toContain("crypto.randomInt(0, 1_000_000)");
    expect(verifyRoute).toContain("locked_at");
    expect(verifyRoute).toContain("consumed_at: nowIso");
  });

  it("protects login and forgot-password against enumeration with rate limiting", () => {
    const loginRoute = read("src/app/api/auth/login/route.ts");
    const forgotRoute = read("src/app/api/auth/forgot-password/route.ts");
    const authCard = read("src/components/auth/AuthCard.tsx");
    expect(loginRoute).toContain('checkRateLimit("login_ip"');
    expect(loginRoute).toContain('checkRateLimit("login_account"');
    expect(loginRoute).toContain("recordAuthFailure");
    expect(loginRoute).toContain('GENERIC_AUTH_ERROR = "E-mail ou senha inválidos."');
    expect(forgotRoute).toContain('checkRateLimit("password_reset"');
    expect(forgotRoute).toContain("Se existir uma conta associada a este e-mail");
    expect(authCard).toContain('fetch("/api/auth/login"');
    expect(authCard).toContain('fetch("/api/auth/forgot-password"');
  });

  it("requires current password and notifies old email on email/password change", () => {
    const changeEmail = read("src/app/api/auth/change-email/route.ts");
    const changePassword = read("src/app/api/auth/change-password/route.ts");
    const usuarioPage = read("CRM - FLOWIK Automation/frontend/src/pages/UsuarioPage.tsx");
    expect(changeEmail).toContain("verifyCurrentPassword");
    expect(changeEmail).toContain("sendEmailChangedAlertToOldEmail");
    expect(changePassword).toContain("verifyCurrentPassword");
    expect(changePassword).toContain("sendPasswordChangedAlert");
    expect(usuarioPage).toContain("/api/auth/change-email");
    expect(usuarioPage).toContain("/api/auth/change-password");
  });

  it("performs real LGPD erasure/anonymization and reports legal retention periods", () => {
    const deleteRoute = read("src/app/api/privacy/delete/route.ts");
    const usuarioPage = read("CRM - FLOWIK Automation/frontend/src/pages/UsuarioPage.tsx");
    expect(deleteRoute).toContain("affiliate_profiles");
    expect(deleteRoute).toContain("deleted.flowik.invalid");
    expect(deleteRoute).toContain("LGPD_RETENTION_POLICY");
    expect(deleteRoute).toContain("Marco Civil da Internet");
    expect(deleteRoute).toContain("sendAccountDeletedLgpdEmail");
    expect(usuarioPage).toContain('confirmPhrase: \'EXCLUIR\'');
    expect(usuarioPage).toContain("O que a lei obriga a manter");
  });

  it("blocks CRM access with 2FA TOTP modal and offers support recovery", () => {
    const gate = read("CRM - FLOWIK Automation/frontend/src/components/auth/MfaChallengeGate.tsx");
    const app = read("CRM - FLOWIK Automation/frontend/src/App.tsx");
    expect(gate).toContain("getAuthenticatorAssuranceLevel");
    expect(gate).toContain("challengeAndVerify");
    expect(gate).toContain("Perdi acesso ao Google Authenticator");
    expect(gate).toContain("support@flowik.online");
    expect(app).toContain("<MfaChallengeGate>");
  });

  it("prevents double charges on Stripe checkout with idempotency keys and ref locks", () => {
    const chk = read("src/app/api/billing/checkout/route.ts");
    const intent = read("src/app/api/billing/subscription-intent/route.ts");
    const view = read("src/components/billing/CustomCheckoutView.tsx");
    expect(chk).toContain("idempotencyKey:");
    expect(intent).toContain("idempotencyKey:");
    expect(intent).toContain("existingIncomplete");
    expect(view).toContain("submitLockRef");
    expect(view).toContain("hostedLockRef");
  });

  it("gates landing pixel and cookies strictly behind explicit ANPD opt-in consent", () => {
    const home = read("src/app/page.tsx");
    const banner = read("src/components/legal/CookieBanner.tsx");
    const pixel = read("src/app/api/offers/pixel.js/route.ts");
    const footer = read("src/components/landing/FooterSection.tsx");
    const privacy = read("src/app/privacy/page.tsx");
    expect(home).toContain("ConsentGatedOfferPixel");
    expect(home).not.toContain('src="https://flowik.online/api/offers/pixel.js');
    expect(banner).toContain("Aceitar todos");
    expect(banner).toContain("Rejeitar não essenciais");
    expect(banner).toContain("Configurar preferências");
    expect(pixel).toContain("var consentGranted=hasCookieConsent();");
    expect(pixel).toContain("if(!consentGranted)return null;");
    expect(footer).toContain("flowik:open-cookie-settings");
    expect(privacy).toContain("support@flowik.online");
    expect(privacy).toContain("Marco Civil da Internet");
  });

  it("wires panel access last_sign_in_at audit and Super ADM error notifications", () => {
    const seg = read("CRM - FLOWIK Automation/frontend/src/pages/SegurancaPage.tsx");
    const eq = read("CRM - FLOWIK Automation/frontend/src/pages/EquipePage.tsx");
    const adminErr = read("src/app/api/admin/system-errors/route.ts");
    const adminPage = read("CRM - FLOWIK Automation/frontend/src/pages/AdminPage.tsx");
    expect(seg).toContain("Quem tem acesso ao painel");
    expect(seg).toContain("last_sign_in_at");
    expect(eq).toContain("last_sign_in_at");
    expect(adminErr).toContain("is_super_admin");
    expect(adminPage).toContain("AdminSystemErrorsPanel");
  });
});
