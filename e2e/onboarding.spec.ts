import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext } from "@playwright/test";

const E2E_SECRET = process.env.FLOWIK_E2E_SANDBOX_SECRET || "";

async function attachE2ESession(
  context: BrowserContext,
  opts: { workspaceId: string; planSlug?: "start" | "professional" | "business"; role?: "owner" | "admin" | "viewer" }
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

test.describe("FLOWIK CRM Gamified Onboarding E2E", () => {
  test("completes full onboarding (0 -> 7), supports skip & reload resume, and unlocks Founder badge", async ({
    context,
    page,
  }) => {
    const workspaceId = `e2e-full-${Date.now()}`;
    await attachE2ESession(context, { workspaceId, planSlug: "start", role: "owner" });

    await page.goto("/onboarding");

    const stageHeading = page.locator("#onboarding-stage").getByRole("heading", { level: 2 });

    // Step 0: Welcome & personalization
    await expect(stageHeading).toContainText(/Boas-vindas|Welcome|Bienvenido/);
    await page.getByRole("button", { name: /Salvar perfil|Save profile|Guardar perfil/i }).click();

    // Step 1: Connect WhatsApp -> Skip non-critical step (0 XP)
    await expect(stageHeading).toContainText(/WhatsApp/);
    await page.getByRole("button", { name: /Pular esta etapa|Skip this step|Saltar este paso/i }).click();

    // Verify resume persistence across full page reload on Step 2
    await expect(stageHeading).toContainText(/Ensine a IA|Teach the AI|Enseña tu negocio/);
    await page.reload();
    await expect(stageHeading).toContainText(/Ensine a IA|Teach the AI|Enseña tu negocio/);

    // Step 2: Knowledge base
    await page
      .locator("#onb-desc")
      .fill("Vendemos CRM com IA que qualifica e responde leads B2B no WhatsApp em segundos.");
    await page.getByRole("button", { name: /Salvar base|Save knowledge|Guardar base/i }).click();

    // Step 3: Qualification (defaults 3 selected)
    await expect(stageHeading).toContainText(/qualifica|qualification|califica/i);
    await page.getByRole("button", { name: /Confirmar perguntas|Confirm qualification|Confirmar preguntas/i }).click();

    // Step 4: Funnel builder -> reorder via accessible button & save
    await expect(stageHeading).toContainText(/funil|pipeline|embudo/i);
    const downBtn = page.getByRole("button", { name: /^(Descer|Down|Bajar)$/i }).first();
    await downBtn.click();
    await page.getByRole("button", { name: /Salvar funil|Save pipeline|Guardar embudo/i }).click();

    // Step 5: Team invites (respecting Start plan seats)
    await expect(stageHeading).toContainText(/equipe|team|equipo/i);
    await page.getByPlaceholder(/@/).fill("vendedor1@flowik.com");
    await page.getByRole("button", { name: /Adicionar convite|Add invite|Agregar invitación/i }).click();
    await page.getByRole("button", { name: /Salvar equipe|Save team|Guardar equipo/i }).click();

    // Step 6: Sandbox AI simulator
    await expect(stageHeading).toContainText(/testar|test it|probamos/i);
    await page.locator("form input[type='text']").fill("Olá, preciso de orçamento para 10 vendedores esta semana");
    await page.getByRole("button", { name: /Enviar teste|Send test|Enviar prueba/i }).click();
    await expect(page.getByText(/91 \(HOT\)/)).toBeVisible();
    await page.getByRole("button", { name: /Aprovar IA|Approve AI|Aprobar IA/i }).click();

    // Step 7: Launch checklist -> Activate Founder Badge
    await expect(stageHeading).toContainText(/entrar no ar|go live|salir en vivo/i);
    await page.getByRole("button", { name: /Ativar e entrar no ar|Activate & go live|Activar y salir en vivo/i }).click();

    await expect(stageHeading).toContainText(/Parabéns|Congratulations|Felicitaciones/);
    await expect(page.locator("footer")).toContainText(/900 XP/);
    await expect(page.locator("footer")).toContainText(/Founder|Fundador/);
  });

  test("enforces role and plan authorization gates (viewer read-only vs Start vs Professional)", async ({
    browser,
  }) => {
    // 1) Viewer role -> read-only banner and disabled primary CTA
    const viewerCtx = await browser.newContext();
    await attachE2ESession(viewerCtx, {
      workspaceId: `e2e-viewer-${Date.now()}`,
      planSlug: "business",
      role: "viewer",
    });
    const viewerPage = await viewerCtx.newPage();
    await viewerPage.goto("/onboarding");
    await expect(viewerPage.getByText(/Modo visualização|View-only mode|Modo lectura/i)).toBeVisible();
    const continueBtn = viewerPage.getByRole("button", { name: /Salvar perfil|Save profile|Guardar perfil/i });
    await expect(continueBtn).toBeDisabled();
    await viewerCtx.close();

    // 2) Professional owner sees bonus steps in timeline while Start hides them
    const proCtx = await browser.newContext();
    await attachE2ESession(proCtx, {
      workspaceId: `e2e-pro-${Date.now()}`,
      planSlug: "professional",
      role: "owner",
    });
    const proPage = await proCtx.newPage();
    await proPage.goto("/onboarding");
    await expect(proPage.locator("aside").first()).toContainText(/Bônus|Bonus|Bono/);
    await proCtx.close();
  });

  test("passes WCAG 2.0 A/AA accessibility checks via axe-core and supports keyboard skip-link", async ({
    context,
    page,
  }) => {
    await attachE2ESession(context, {
      workspaceId: `e2e-a11y-${Date.now()}`,
      planSlug: "start",
      role: "owner",
    });

    await page.goto("/onboarding");
    await page.keyboard.press("Tab");
    const skipLink = page.getByRole("link", { name: /Pular para o conteúdo|Skip to current|Saltar al contenido/i });
    await expect(skipLink).toBeFocused();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();

    expect(results.violations).toEqual([]);
  });

  test("completes cleanly on low-end mobile (CPU 4x throttle + Slow 4G + NO WebGL)", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });

    // Block WebGL / WebGL2 completely before any page script executes
    await context.addInitScript(() => {
      const origGetContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") {
          return null;
        }
        return origGetContext.apply(this, [type, ...args] as Parameters<typeof origGetContext>);
      } as typeof origGetContext;
    });

    await attachE2ESession(context, {
      workspaceId: `e2e-lowend-${Date.now()}`,
      planSlug: "start",
      role: "owner",
    });

    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // Apply Chrome DevTools 4x CPU throttling and Slow 4G network
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });

    await page.goto("/onboarding");

    // Mobile horizontal stepper + Flo collapsible tip toggle render smoothly without WebGL
    const tipBtn = page.getByRole("button", { name: /Dica do Flo|Flo’s tip|Consejo de Flo/i });
    await expect(tipBtn).toBeVisible();
    await tipBtn.click();
    await expect(tipBtn).toHaveAttribute("aria-expanded", "true");
    await expect(tipBtn.locator("..").getByText(/objetivo principal|main goal/i)).toBeVisible();

    // Advance step 0 under throttled conditions with zero runtime errors
    await page.getByRole("button", { name: /Salvar perfil|Save profile|Guardar perfil/i }).click();
    await expect(page.locator("#onboarding-stage").getByRole("heading", { level: 2 })).toContainText(/WhatsApp/);
    expect(pageErrors).toEqual([]);

    await context.close();
  });
});
