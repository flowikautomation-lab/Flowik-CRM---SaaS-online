import { expect, test, type BrowserContext } from "@playwright/test";

const E2E_SECRET = process.env.FLOWIK_E2E_SANDBOX_SECRET || "";

async function attachE2ESession(
  context: BrowserContext,
  opts: { workspaceId: string; planSlug?: "start" | "professional" | "business"; role?: "owner" | "admin" }
) {
  await context.addCookies([
    {
      name: "flowik_e2e_session",
      value: encodeURIComponent(
        JSON.stringify({
          secret: E2E_SECRET,
          workspaceId: opts.workspaceId,
          planSlug: opts.planSlug ?? "start",
          role: opts.role ?? "owner",
        })
      ),
      domain: "127.0.0.1",
      path: "/",
    },
    {
      name: "flowik_cookie_consent",
      value: "essential",
      domain: "127.0.0.1",
      path: "/",
    },
  ]);
}

test.describe("Onboarding Framer Motion — Focus, Interruptibility, Reduced Motion & CLS", () => {
  test("moves focus to step heading, announces progress politely, supports forward/back/skip/resume, and keeps CLS < 0.05", async ({
    context,
    page,
  }) => {
    const workspaceId = `e2e-motion-${Date.now()}`;
    await attachE2ESession(context, { workspaceId, planSlug: "start", role: "owner" });

    // Start observing CLS before navigation commits
    await page.addInitScript(() => {
      (window as unknown as { __clsScore: number }).__clsScore = 0;
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>) {
          if (!entry.hadRecentInput && typeof entry.value === "number") {
            (window as unknown as { __clsScore: number }).__clsScore += entry.value;
          }
        }
      });
      observer.observe({ type: "layout-shift", buffered: true });
    });

    await page.goto("/onboarding");

    const stageHeading = page.locator("#onboarding-stage").getByRole("heading", { level: 2 });
    const liveRegion = page.getByTestId("onboarding-live-region");

    // Step 0 -> Step 1 (forward)
    await expect(stageHeading).toContainText(/Boas-vindas|Welcome|Bienvenido/);
    await expect(liveRegion).toContainText(/1.*8/);
    await page.getByRole("button", { name: /Salvar perfil|Save profile|Guardar perfil/i }).click();

    await expect(stageHeading).toContainText(/WhatsApp/);
    await expect(stageHeading).toBeFocused();
    await expect(liveRegion).toContainText(/2.*8/);

    // Rapid interruptible back -> forward clicks via timeline should never freeze or trap clicks
    const welcomeNav = page.locator("aside").first().getByRole("button", { name: /Boas-vindas|Welcome|Bienvenido/i });
    const waNav = page.locator("aside").first().getByRole("button", { name: /WhatsApp/i });
    await welcomeNav.click();
    await waNav.click();
    await expect(stageHeading).toContainText(/WhatsApp/);
    await expect(stageHeading).toBeFocused();

    // Skip non-critical step (WhatsApp) -> lands on Knowledge (Step 2)
    await page.getByRole("button", { name: /Pular esta etapa|Skip this step|Saltar este paso/i }).click();
    await expect(stageHeading).toContainText(/Ensine a IA|Teach the AI|Enseña tu negocio/);
    await expect(stageHeading).toBeFocused();
    await expect(liveRegion).toContainText(/3.*8/);

    // Reload resume keeps user on Step 2
    await page.reload();
    await expect(stageHeading).toContainText(/Ensine a IA|Teach the AI|Enseña tu negocio/);

    // Measure CLS across initial load + multiple animated transitions
    const cls = await page.evaluate(() => (window as unknown as { __clsScore: number }).__clsScore);
    expect(cls).toBeLessThan(0.05);
  });

  test("completes full onboarding cleanly with prefers-reduced-motion: reduce and shows Dashboard CTA", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      reducedMotion: "reduce",
      viewport: { width: 1280, height: 800 },
    });
    const workspaceId = `e2e-motion-reduced-${Date.now()}`;
    await attachE2ESession(context, { workspaceId, planSlug: "start", role: "owner" });

    const page = await context.newPage();
    await page.goto("/onboarding");

    const stageHeading = page.locator("#onboarding-stage").getByRole("heading", { level: 2 });

    // Step 0 -> 1
    await page.getByRole("button", { name: /Salvar perfil|Save profile|Guardar perfil/i }).click();
    await expect(stageHeading).toContainText(/WhatsApp/);
    await expect(stageHeading).toBeFocused();

    // Skip Step 1 -> Step 2
    await page.getByRole("button", { name: /Pular esta etapa|Skip this step|Saltar este paso/i }).click();
    await expect(stageHeading).toContainText(/Ensine a IA|Teach the AI|Enseña tu negocio/);

    // Step 2 -> Step 3
    await page
      .locator("#onb-desc")
      .fill("CRM B2B com atendimento e qualificação automática no WhatsApp.");
    await page.getByRole("button", { name: /Salvar base|Save knowledge|Guardar base/i }).click();
    await expect(stageHeading).toContainText(/qualifica|qualification|califica/i);

    // Step 3 -> Step 4
    await page.getByRole("button", { name: /Confirmar perguntas|Confirm qualification|Confirmar preguntas/i }).click();
    await expect(stageHeading).toContainText(/funil|pipeline|embudo/i);

    // Step 4 -> Step 5
    await page.getByRole("button", { name: /Salvar funil|Save pipeline|Guardar embudo/i }).click();
    await expect(stageHeading).toContainText(/equipe|team|equipo/i);

    // Step 5 -> Step 6
    await page.getByRole("button", { name: /Salvar equipe|Save team|Guardar equipo/i }).click();
    await expect(stageHeading).toContainText(/testar|test it|probamos/i);

    // Step 6 -> Step 7
    await page.locator("form input[type='text']").fill("Olá, preciso de orçamento para 10 vendedores esta semana");
    await page.getByRole("button", { name: /Enviar teste|Send test|Enviar prueba/i }).click();
    await expect(page.getByText(/91 \(HOT\)/)).toBeVisible();
    await page.getByRole("button", { name: /Aprovar IA|Approve AI|Aprobar IA/i }).click();
    await expect(stageHeading).toContainText(/entrar no ar|go live|salir en vivo/i);

    // Step 7 -> Completion with "Ir para o Dashboard" CTA
    await page.getByRole("button", { name: /Ativar e entrar no ar|Activate & go live|Activar y salir en vivo/i }).click();
    await expect(stageHeading).toContainText(/Parabéns|Congratulations|Felicitaciones/);
    await expect(page.getByRole("link", { name: /Ir para o Dashboard|Go to Dashboard|Ir al Dashboard/i })).toHaveAttribute(
      "href",
      "/dashboard"
    );

    await context.close();
  });
});
