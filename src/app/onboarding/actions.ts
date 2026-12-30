"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  ONBOARDING_REWARD_CONFIG,
  ONBOARDING_STEPS,
  getNextStepKey,
  getStepDefinition,
  getVisibleStepsForPlan,
  type OnboardingBadgeKey,
  type OnboardingStepKey,
} from "@config/onboarding";
import { PLAN_CATALOG, TRIAL_MAX_INVITES, planMeetsMinimum } from "@config/plans";
import { readServerEnv } from "@/lib/env";
import { routeLlmCompletion } from "@/lib/ai/llm-router";
import { emitSecurityEvent } from "@/lib/security/audit";
import { sanitizeHtmlServer } from "@/lib/security/validation";
import { recordServerOnboardingAnalytics } from "@/lib/onboarding/analytics";
import {
  completeE2EStep,
  getActiveE2ESessionFromCookies,
  getOrCreateE2ESnapshot,
} from "@/lib/onboarding/e2e-harness";
import {
  DEFAULT_AGENT_HORARIOS,
  buildOnboardingSnapshot,
  markStepCompletedServer,
  resolveServerOnboardingContext,
  syncWorkspaceGamification,
  upsertOnboardingResponses,
  type OnboardingSnapshot,
} from "@/lib/onboarding/server";
import { buildSegmentGoalAgentTemplate } from "@/lib/onboarding/templates";
import { getWahaAdapter } from "@/lib/whatsapp/waha-adapter";
import { getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";

export interface OnboardingActionResult<T = unknown> {
  ok: boolean;
  error?: string;
  code?: string;
  requiredPlan?: string;
  snapshot?: OnboardingSnapshot;
  unlockedBadge?: OnboardingBadgeKey | null;
  completed?: boolean;
  data?: T;
}

const welcomeSchema = z
  .object({
    goal: z.enum(["attend", "qualify", "schedule"]),
    segment: z.enum(["saas", "ecommerce", "clinic", "real_estate", "agency", "education"]),
    timezone: z.string().trim().min(3).max(64),
    language: z.enum(["pt-BR", "en", "es"]),
    country: z.string().trim().min(2).max(64).optional(),
    annualRevenue: z.string().trim().min(2).max(64).optional(),
    businessAddress: z.string().trim().max(300).optional(),
    googleMapsUrl: z
      .string()
      .trim()
      .max(500)
      .refine((v) => !v || /^https?:\/\//i.test(v), "Invalid Google Maps URL")
      .optional(),
  })
  .strict();

const whatsappQrSchema = z
  .object({
    riskAcknowledged: z.literal(true),
  })
  .strict();

const knowledgeSchema = z
  .object({
    description: z.string().trim().max(2000).default(""),
    tone: z.enum(["consultative", "friendly", "executive"]),
    faqs: z.string().trim().max(4000).default(""),
    skills: z
      .array(
        z.object({
          id: z.string().trim().max(80).optional(),
          nome: z.string().trim().min(1).max(120),
          descricao: z.string().trim().max(500).default(""),
        })
      )
      .max(20)
      .optional(),
    products: z
      .array(
        z.object({
          id: z.string().trim().max(80).optional(),
          nome: z.string().trim().min(1).max(120),
          preco: z.number().finite().min(0).max(9999999).nullable().optional(),
          descricao: z.string().trim().max(500).default(""),
        })
      )
      .max(30)
      .optional(),
    integracoesConfig: z
      .record(
        z.string(),
        z.object({
          ler: z.boolean().optional(),
          enviar: z.boolean().optional(),
        })
      )
      .optional(),
  })
  .strict();

const qualificationSchema = z
  .object({
    questions: z.array(z.string().trim().min(4).max(240)).min(3).max(5),
  })
  .strict();

const funnelSchema = z
  .object({
    pipelineName: z.string().trim().min(2).max(80),
    stages: z
      .array(
        z.object({
          name: z.string().trim().min(2).max(48),
          color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).default("#8B5CF6"),
        })
      )
      .min(3)
      .max(12),
    extraFunnelsRequested: z.number().int().min(0).max(5).optional(),
  })
  .strict();

const teamInviteSchema = z
  .object({
    invites: z
      .array(
        z.object({
          email: z.string().trim().email().max(160),
          role: z.enum(["admin", "manager", "agent", "viewer", "member"]),
        })
      )
      .max(25),
  })
  .strict();

const sandboxMessageSchema = z
  .object({
    message: z.string().trim().min(2).max(500),
  })
  .strict();

const launchSchema = z
  .object({
    aiDisclosureEnabled: z.literal(true),
    humanHandoffEnabled: z.literal(true),
    businessHoursConfirmed: z.literal(true),
  })
  .strict();

const stepKeySchema = z.enum([
  "welcome",
  "whatsapp",
  "knowledge",
  "qualification",
  "funnel",
  "team",
  "sandbox",
  "launch",
  "bonus_flows",
  "bonus_hours",
]);

function handleActionError(err: unknown): OnboardingActionResult {
  const msg = err instanceof Error ? err.message : "Operation failed";
  if (msg === "UNAUTHENTICATED") return { ok: false, error: "Authentication required", code: "unauthenticated" };
  if (msg === "RATE_LIMITED") return { ok: false, error: "Rate limit exceeded. Wait a moment.", code: "rate_limited" };
  if (msg.includes("FORBIDDEN") || msg.includes("lacks permission")) {
    return { ok: false, error: "Only Workspace Owners or Admins can complete onboarding steps.", code: "forbidden" };
  }
  return { ok: false, error: msg };
}

export async function loadOnboardingSnapshotAction(): Promise<OnboardingActionResult> {
  try {
    const e2e = await getActiveE2ESessionFromCookies();
    if (e2e) {
      return { ok: true, snapshot: getOrCreateE2ESnapshot(e2e) };
    }
    const ctx = await resolveServerOnboardingContext(false);
    const snapshot = await buildOnboardingSnapshot(ctx);
    return { ok: true, snapshot };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function selectOnboardingStepAction(rawStep: OnboardingStepKey): Promise<OnboardingActionResult> {
  try {
    const parsed = stepKeySchema.safeParse(rawStep);
    if (!parsed.success) return { ok: false, error: "Invalid onboarding step" };

    const e2e = await getActiveE2ESessionFromCookies();
    if (e2e) {
      const snap = getOrCreateE2ESnapshot(e2e);
      if (!snap.steps.some((s) => s.stepKey === parsed.data)) {
        return {
          ok: false,
          error: "This step requires Professional plan or higher.",
          code: "plan_required",
          requiredPlan: "professional",
        };
      }
      snap.currentStepKey = parsed.data;
      return { ok: true, snapshot: { ...snap } };
    }

    const ctx = await resolveServerOnboardingContext(false);
    const visible = getVisibleStepsForPlan(ctx.planSlug);
    const targetDef = visible.find((s) => s.key === parsed.data);
    if (!targetDef) {
      return {
        ok: false,
        error: "This step requires Professional plan or higher.",
        code: "plan_required",
        requiredPlan: "professional",
      };
    }

    if (ctx.canMutate) {
      await Promise.all([
        ctx.admin
          .from("onboarding_workspace_state")
          .update({ current_step_key: parsed.data })
          .eq("workspace_id", ctx.workspaceId),
        ctx.admin
          .from("profiles")
          .update({ onboarding_passo: targetDef.index })
          .eq("id", ctx.userId),
      ]);
    }

    const snapshot = await buildOnboardingSnapshot(ctx);
    snapshot.currentStepKey = parsed.data;
    return { ok: true, snapshot };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function skipOnboardingStepAction(rawStep: OnboardingStepKey): Promise<OnboardingActionResult> {
  try {
    const parsed = stepKeySchema.safeParse(rawStep);
    if (!parsed.success) return { ok: false, error: "Invalid step key" };

    const def = getStepDefinition(parsed.data);
    if (!def.skippable) {
      return { ok: false, error: "This essential step cannot be skipped.", code: "step_required" };
    }

    const e2e = await getActiveE2ESessionFromCookies();
    if (e2e) {
      const snap = getOrCreateE2ESnapshot(e2e);
      if (!snap.canMutate) return { ok: false, error: "Only Workspace Owners or Admins can complete onboarding steps.", code: "forbidden" };
      completeE2EStep(snap, parsed.data, true);
      await recordServerOnboardingAnalytics({
        workspaceId: snap.workspaceId,
        userId: snap.userId,
        eventName: "step_skipped",
        stepKey: parsed.data,
        e2eMode: true,
      });
      return { ok: true, snapshot: { ...snap } };
    }

    const ctx = await resolveServerOnboardingContext(true);
    await ctx.admin.from("onboarding_progress").upsert(
      {
        workspace_id: ctx.workspaceId,
        user_id: ctx.userId,
        step_key: parsed.data,
        status: "skipped",
        xp: 0,
      },
      { onConflict: "workspace_id,step_key" }
    );

    const nextKey = getNextStepKey(parsed.data, ctx.planSlug);
    await syncWorkspaceGamification(ctx, nextKey);

    let completed = false;
    if (parsed.data === "team") {
      const nowIso = new Date().toISOString();
      await Promise.all([
        ctx.admin
          .from("organizations")
          .update({ onboarding_completed: true })
          .eq("id", ctx.workspaceId),
        ctx.admin
          .from("profiles")
          .update({ onboarding_concluido_em: nowIso })
          .eq("id", ctx.userId),
        ctx.admin
          .from("onboarding_workspace_state")
          .update({ completed_at: nowIso, current_step_key: "team" })
          .eq("workspace_id", ctx.workspaceId),
        ctx.admin
          .from("tenants")
          .update({ ia_ativa: true, onboarding_completed: true })
          .eq("id", ctx.tenantId),
        ctx.admin.from("ai_agents").update({ ativo: true }).eq("tenant_id", ctx.tenantId),
        ctx.admin.from("tenant_members").upsert(
          {
            tenant_id: ctx.tenantId,
            user_id: ctx.userId,
            role: ctx.role === "owner" ? "owner" : ctx.role === "admin" ? "admin" : "agente",
          },
          { onConflict: "tenant_id,user_id", ignoreDuplicates: true }
        ),
        upsertOnboardingResponses(ctx, { team: { invites: [], skipped: true } }, { markCompleted: true }),
      ]);
      completed = true;
    }

    await emitSecurityEvent({
      organizationId: ctx.workspaceId,
      requestId: ctx.requestId,
      actorUserId: ctx.userId,
      eventType: `onboarding_step_skipped:${parsed.data}`,
      resource: "route:/onboarding",
      severity: "info",
      ipAddress: ctx.ipAddress,
    });

    await recordServerOnboardingAnalytics({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      eventName: "step_skipped",
      stepKey: parsed.data,
    });

    const snapshot = await buildOnboardingSnapshot(ctx);
    return { ok: true, snapshot, completed };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function saveWelcomeStepAction(rawInput: z.infer<typeof welcomeSchema>): Promise<OnboardingActionResult> {
  try {
    const parsed = welcomeSchema.safeParse(rawInput);
    if (!parsed.success) return { ok: false, error: "Invalid welcome preferences" };

    const e2e = await getActiveE2ESessionFromCookies();
    if (e2e) {
      const snap = getOrCreateE2ESnapshot(e2e);
      if (!snap.canMutate) return { ok: false, error: "Forbidden", code: "forbidden" };
      snap.personalization = parsed.data;
      const e2eTpl = buildSegmentGoalAgentTemplate({
        segment: parsed.data.segment,
        goal: parsed.data.goal,
        language: parsed.data.language,
        organizationName: snap.organizationName,
        annualRevenue: parsed.data.annualRevenue,
        businessAddress: parsed.data.businessAddress,
        googleMapsUrl: parsed.data.googleMapsUrl,
      });
      snap.knowledge.description = e2eTpl.prompt;
      snap.knowledge.tone = e2eTpl.tone;
      snap.knowledge.faqs = e2eTpl.faqs;
      snap.knowledge.skills = e2eTpl.skills.map((sk, idx) => ({
        id: `tpl-sk-${idx}`,
        nome: sk.nome,
        descricao: sk.descricao,
      }));
      snap.knowledge.integracoesConfig = e2eTpl.integracoesConfig;
      snap.qualification.questions = e2eTpl.qualificationQuestions;
      snap.funnel.stages = e2eTpl.funnelStages.map((st, idx) => ({
        id: `tpl-st-${idx}`,
        name: st.name,
        color: st.color,
        order: idx + 1,
      }));
      const badge = completeE2EStep(snap, "welcome");
      await recordServerOnboardingAnalytics({
        workspaceId: snap.workspaceId,
        userId: snap.userId,
        eventName: "step_completed",
        stepKey: "welcome",
        e2eMode: true,
      });
      return { ok: true, snapshot: { ...snap }, unlockedBadge: badge };
    }

    const ctx = await resolveServerOnboardingContext(true);
    const { goal, segment, timezone, language, country, annualRevenue, businessAddress, googleMapsUrl } = parsed.data;

    const tpl = buildSegmentGoalAgentTemplate({
      segment,
      goal,
      language,
      organizationName: ctx.organizationName,
      annualRevenue,
      businessAddress,
      googleMapsUrl,
    });

    const [{ data: existingTenant }, { data: progressRows }] = await Promise.all([
      ctx.admin
        .from("tenants")
        .select("crm_preferences")
        .eq("id", ctx.tenantId)
        .maybeSingle(),
      ctx.admin
        .from("onboarding_progress")
        .select("step_key, status")
        .eq("workspace_id", ctx.workspaceId)
        .in("step_key", ["knowledge", "funnel", "qualification"]),
    ]);
    const stepStatusMap = new Map(
      (progressRows || []).map((r) => [String(r.step_key), String(r.status)])
    );
    const knowledgeDone = stepStatusMap.get("knowledge") === "completed";
    const funnelDone = stepStatusMap.get("funnel") === "completed";

    const mergedCrmPrefs = {
      ...((existingTenant?.crm_preferences as Record<string, unknown> | null) ?? {}),
      onboarding_goal: goal,
      onboarding_segment: segment,
      qualification_questions: tpl.qualificationQuestions,
      ...(country ? { country } : {}),
      ...(annualRevenue ? { annual_revenue: annualRevenue } : {}),
      ...(businessAddress || googleMapsUrl
        ? {
            business_location: {
              address: businessAddress || null,
              google_maps_url: googleMapsUrl || null,
            },
          }
        : {}),
      localization: {
        ...(((existingTenant?.crm_preferences as Record<string, unknown> | null)
          ?.localization as Record<string, unknown> | undefined) ?? {}),
        language,
        timezone,
      },
    };

    const personalizationPayload = {
      goal,
      segment,
      timezone,
      language,
      ...(country ? { country } : {}),
      ...(annualRevenue ? { annualRevenue } : {}),
      ...(businessAddress ? { businessAddress } : {}),
      ...(googleMapsUrl ? { googleMapsUrl } : {}),
    };

    const tenantUpdatePayload: Record<string, unknown> = {
      business_segment: segment,
      timezone,
      ia_prompt: tpl.prompt,
      ia_ativa: true,
      crm_preferences: mergedCrmPrefs,
    };
    if (businessAddress !== undefined) tenantUpdatePayload.business_address = businessAddress || null;
    if (googleMapsUrl !== undefined) tenantUpdatePayload.google_maps_url = googleMapsUrl || null;

    await Promise.all([
      ctx.admin
        .from("organizations")
        .update({ business_segment: segment, onboarding_step: 1 })
        .eq("id", ctx.workspaceId),
      ctx.admin
        .from("tenants")
        .update(tenantUpdatePayload)
        .eq("id", ctx.tenantId),
      ctx.admin
        .from("onboarding_workspace_state")
        .update({
          personalization: personalizationPayload,
        })
        .eq("workspace_id", ctx.workspaceId),
    ]);

    // Auto-configure commercial AI Agent template + focus (skills, FAQs, tone, prompt, integrations)
    const { data: agents } = await ctx.admin
      .from("ai_agents")
      .select("id, tipo, empresa_info, integracoes_config")
      .eq("tenant_id", ctx.tenantId)
      .order("criado_em", { ascending: true });

    let primaryAgentId: string | null =
      agents?.find((a) => a.tipo === "atendimento")?.id || agents?.[0]?.id || null;

    if (primaryAgentId) {
      for (const ag of agents || []) {
        const prevEmp =
          ag.empresa_info && typeof ag.empresa_info === "object" && !Array.isArray(ag.empresa_info)
            ? (ag.empresa_info as Record<string, unknown>)
            : {};
        const prevInt =
          ag.integracoes_config &&
          typeof ag.integracoes_config === "object" &&
          !Array.isArray(ag.integracoes_config)
            ? (ag.integracoes_config as Record<string, { ler?: boolean; enviar?: boolean }>)
            : {};
        const isPrimary = ag.id === primaryAgentId;
        const patch: Record<string, unknown> = {
          ...(businessAddress || googleMapsUrl
            ? {
                empresa_info: {
                  ...prevEmp,
                  ...(businessAddress ? { localizacao: businessAddress } : {}),
                  ...(googleMapsUrl ? { google_maps_url: googleMapsUrl } : {}),
                },
              }
            : {}),
        };
        if (isPrimary && !knowledgeDone) {
          patch.ativo = true;
          patch.personalidade = tpl.tone;
          patch.prompt = tpl.prompt;
          patch.integracoes_config = { ...prevInt, ...tpl.integracoesConfig };
        }
        if (Object.keys(patch).length > 0) {
          await ctx.admin
            .from("ai_agents")
            .update(patch)
            .eq("id", ag.id)
            .eq("tenant_id", ctx.tenantId);
        }
      }
    } else {
      const { data: createdAgent } = await ctx.admin
        .from("ai_agents")
        .insert({
          tenant_id: ctx.tenantId,
          tipo: "atendimento",
          pilar: "atendimento",
          nome: "Atendimento Comercial",
          ativo: true,
          personalidade: tpl.tone,
          prompt: tpl.prompt,
          transferir_apos_minutos: 15,
          horarios: DEFAULT_AGENT_HORARIOS,
          integracoes_config: tpl.integracoesConfig,
          empresa_info:
            businessAddress || googleMapsUrl
              ? {
                  ...(businessAddress ? { localizacao: businessAddress } : {}),
                  ...(googleMapsUrl ? { google_maps_url: googleMapsUrl } : {}),
                }
              : {},
        })
        .select("id")
        .single();
      primaryAgentId = createdAgent?.id ? String(createdAgent.id) : null;
    }

    if (primaryAgentId && !knowledgeDone) {
      const { data: existingFaq } = await ctx.admin
        .from("agent_knowledge")
        .select("id")
        .eq("tenant_id", ctx.tenantId)
        .eq("titulo", "FAQs Rápidas")
        .maybeSingle();

      if (existingFaq?.id) {
        await ctx.admin
          .from("agent_knowledge")
          .update({ conteudo: tpl.faqs, agent_id: primaryAgentId })
          .eq("id", existingFaq.id);
      } else {
        await ctx.admin.from("agent_knowledge").insert({
          agent_id: primaryAgentId,
          tenant_id: ctx.tenantId,
          titulo: "FAQs Rápidas",
          conteudo: tpl.faqs,
        });
      }

      await ctx.admin
        .from("agent_skills")
        .delete()
        .eq("tenant_id", ctx.tenantId)
        .eq("agent_id", primaryAgentId);

      if (tpl.skills.length > 0) {
        await ctx.admin.from("agent_skills").insert(
          tpl.skills.map((sk) => ({
            agent_id: primaryAgentId,
            tenant_id: ctx.tenantId,
            nome: sk.nome,
            descricao: sk.descricao,
          }))
        );
      }
    }

    if (!funnelDone) {
      await ctx.admin.from("pipeline_stages").delete().eq("tenant_id", ctx.tenantId);
      const stageRows = tpl.funnelStages.map((st, idx) => ({
        tenant_id: ctx.tenantId,
        nome: st.name,
        ordem: idx + 1,
        cor: st.color,
        is_inicial: idx === 0,
        tipo: idx === tpl.funnelStages.length - 1 ? "ganho" : "aberto",
      }));
      await ctx.admin.from("pipeline_stages").insert(stageRows);
    }

    const unlockedBadge = await markStepCompletedServer(ctx, "welcome", personalizationPayload);
    await upsertOnboardingResponses(ctx, {
      welcome: personalizationPayload,
      knowledge_template: {
        segment,
        goal,
        tone: tpl.tone,
        prompt: tpl.prompt,
      },
    });
    const snapshot = await buildOnboardingSnapshot(ctx);
    return { ok: true, snapshot, unlockedBadge };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function requestWhatsappQrAction(
  rawInput: z.infer<typeof whatsappQrSchema>
): Promise<OnboardingActionResult<{ qrDataUrl: string | null; sessionName: string; status: string }>> {
  try {
    const parsed = whatsappQrSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: "You must acknowledge the unofficial QR connection notice before generating a QR code.",
      };
    }

    const ctx = await resolveServerOnboardingContext(true);
    const sessionName = `flowik-${ctx.workspaceId.slice(0, 8)}`;

    // Record server-side acknowledgment and session initialization
    await ctx.admin.from("whatsapp_sessions").upsert(
      {
        tenant_id: ctx.tenantId,
        session_name: sessionName,
        status: "SCAN_QR_CODE",
      },
      { onConflict: "session_name" }
    );

    let qrDataUrl: string | null = null;
    try {
      const adapter = getWahaAdapter();
      const config = getWahaRuntimeConfig();
      await adapter.createAndStartSession({
        sessionName,
        webhookUrl: config.webhookPublicUrl,
        webhookHmacSecret: config.webhookHmacSecret || "",
      });
      const qrResult = await adapter.getQrImage(sessionName);
      if (qrResult?.buffer) {
        qrDataUrl = `data:${qrResult.mimeType || "image/png"};base64,${qrResult.buffer.toString("base64")}`;
      }
    } catch {
      // Return safely without exposing internal endpoints or API keys
      qrDataUrl = null;
    }

    await emitSecurityEvent({
      organizationId: ctx.workspaceId,
      requestId: ctx.requestId,
      actorUserId: ctx.userId,
      eventType: "onboarding_whatsapp_qr_requested",
      resource: "route:/onboarding",
      severity: "info",
      ipAddress: ctx.ipAddress,
      metadata: { sessionName, riskAcknowledged: true, liveQrFetched: Boolean(qrDataUrl) },
    });

    const snapshot = await buildOnboardingSnapshot(ctx);
    return {
      ok: true,
      snapshot,
      data: {
        qrDataUrl,
        sessionName,
        status: snapshot.whatsapp.status,
      },
    };
  } catch (err) {
    return handleActionError(err) as OnboardingActionResult<{
      qrDataUrl: string | null;
      sessionName: string;
      status: string;
    }>;
  }
}

export async function verifyWhatsappStepAction(): Promise<OnboardingActionResult> {
  try {
    const ctx = await resolveServerOnboardingContext(true);

    // Server-side verification: WhatsApp step is ONLY completed if DB session status is WORKING
    const { data: sessionRow } = await ctx.admin
      .from("whatsapp_sessions")
      .select("status, session_name, numero")
      .eq("tenant_id", ctx.tenantId)
      .limit(1)
      .maybeSingle();

    let liveStatus = sessionRow?.status || "STOPPED";

    // Check live WAHA adapter when DB hasn't flipped yet
    if (liveStatus !== "WORKING" && sessionRow?.session_name) {
      try {
        const adapter = getWahaAdapter();
        const live = await adapter.getSessionStatus(sessionRow.session_name);
        if (live.status === "connected") {
          liveStatus = "WORKING";
          await ctx.admin
            .from("whatsapp_sessions")
            .update({
              status: "WORKING",
              ...(live.phoneLast4 ? { phone_last4: live.phoneLast4 } : {}),
            })
            .eq("session_name", sessionRow.session_name);
        }
      } catch {
        // Ignore transient network errors and rely on DB state
      }
    }

    if (liveStatus !== "WORKING") {
      const snapshot = await buildOnboardingSnapshot(ctx);
      return {
        ok: false,
        code: "whatsapp_not_connected",
        error: "WhatsApp session is not WORKING yet on the server.",
        snapshot,
      };
    }

    const unlockedBadge = await markStepCompletedServer(ctx, "whatsapp", {
      verifiedSession: sessionRow?.session_name,
      verifiedAt: new Date().toISOString(),
    });
    await recordServerOnboardingAnalytics({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      eventName: "whatsapp_connected",
      stepKey: "whatsapp",
      metadata: { session: sessionRow?.session_name },
    });
    const snapshot = await buildOnboardingSnapshot(ctx);
    return { ok: true, snapshot, unlockedBadge };
  } catch (err) {
    return handleActionError(err);
  }
}

async function persistKnowledgeToDatabase(
  ctx: Awaited<ReturnType<typeof resolveServerOnboardingContext>>,
  data: z.infer<typeof knowledgeSchema>
): Promise<{
  cleanDesc: string;
  cleanFaqs: string;
  agentId: string | null;
}> {
  const cleanDesc = sanitizeHtmlServer(data.description);
  const cleanFaqs = sanitizeHtmlServer(data.faqs);

  let { data: agent } = await ctx.admin
    .from("ai_agents")
    .select("id")
    .eq("tenant_id", ctx.tenantId)
    .order("criado_em", { ascending: true })
    .limit(1)
    .maybeSingle();

  const agentPatch: Record<string, unknown> = {
    personalidade: data.tone,
    ativo: true,
    ...(cleanDesc ? { prompt: cleanDesc } : {}),
    ...(data.integracoesConfig ? { integracoes_config: data.integracoesConfig } : {}),
  };

  if (agent?.id) {
    await Promise.all([
      ctx.admin.from("ai_agents").update(agentPatch).eq("id", agent.id).eq("tenant_id", ctx.tenantId),
      ...(cleanDesc
        ? [ctx.admin.from("tenants").update({ ia_prompt: cleanDesc }).eq("id", ctx.tenantId)]
        : []),
    ]);
  } else {
    const { data: created } = await ctx.admin
      .from("ai_agents")
      .insert({
        tenant_id: ctx.tenantId,
        tipo: "atendimento",
        pilar: "atendimento",
        nome: "Atendimento Comercial",
        ativo: true,
        personalidade: data.tone,
        prompt: cleanDesc || "Você é o assistente comercial da empresa.",
        transferir_apos_minutos: 15,
        horarios: DEFAULT_AGENT_HORARIOS,
        ...(data.integracoesConfig ? { integracoes_config: data.integracoesConfig } : {}),
      })
      .select("id")
      .single();
    agent = created;
    if (cleanDesc) {
      await ctx.admin.from("tenants").update({ ia_prompt: cleanDesc }).eq("id", ctx.tenantId);
    }
  }

  if (agent?.id) {
    const { data: existingFaq } = await ctx.admin
      .from("agent_knowledge")
      .select("id")
      .eq("tenant_id", ctx.tenantId)
      .eq("titulo", "FAQs Rápidas")
      .maybeSingle();

    if (cleanFaqs.length > 0) {
      if (existingFaq?.id) {
        await ctx.admin
          .from("agent_knowledge")
          .update({ conteudo: cleanFaqs, agent_id: agent.id })
          .eq("id", existingFaq.id);
      } else {
        await ctx.admin.from("agent_knowledge").insert({
          agent_id: agent.id,
          tenant_id: ctx.tenantId,
          titulo: "FAQs Rápidas",
          conteudo: cleanFaqs,
        });
      }
    } else if (existingFaq?.id) {
      await ctx.admin.from("agent_knowledge").delete().eq("id", existingFaq.id);
    }
  }

  // Persist Skills (synced directly with CRM Agentes page)
  if (agent?.id && Array.isArray(data.skills)) {
    await ctx.admin
      .from("agent_skills")
      .delete()
      .eq("tenant_id", ctx.tenantId)
      .eq("agent_id", agent.id);
    if (data.skills.length > 0) {
      await ctx.admin.from("agent_skills").insert(
        data.skills.map((sk) => ({
          agent_id: agent!.id,
          tenant_id: ctx.tenantId,
          nome: sanitizeHtmlServer(sk.nome),
          descricao: sanitizeHtmlServer(sk.descricao || ""),
        }))
      );
    }
  }

  // Full sync for Products (add, update, and remove deleted items for this tenant)
  if (Array.isArray(data.products)) {
    const { data: existingProds } = await ctx.admin
      .from("products")
      .select("id, nome")
      .eq("tenant_id", ctx.tenantId);

    const existingRows = existingProds || [];
    const byId = new Map(existingRows.map((p) => [String(p.id), p]));
    const byName = new Map(
      existingRows.map((p) => [String(p.nome || "").trim().toLowerCase(), String(p.id)])
    );
    const keepIds = new Set<string>();
    const toInsert: Array<{
      tenant_id: string;
      nome: string;
      preco: number | null;
      descricao: string | null;
      ativo: boolean;
    }> = [];

    for (const prod of data.products) {
      const cleanName = sanitizeHtmlServer(prod.nome);
      if (!cleanName) continue;
      const cleanProdDesc = sanitizeHtmlServer(prod.descricao || "") || null;
      const matchedId =
        (prod.id && byId.has(prod.id) ? prod.id : null) ||
        byName.get(cleanName.toLowerCase()) ||
        null;

      if (matchedId) {
        keepIds.add(matchedId);
        await ctx.admin
          .from("products")
          .update({
            nome: cleanName,
            preco: prod.preco ?? null,
            descricao: cleanProdDesc,
            ativo: true,
          })
          .eq("id", matchedId)
          .eq("tenant_id", ctx.tenantId);
      } else {
        toInsert.push({
          tenant_id: ctx.tenantId,
          nome: cleanName,
          preco: prod.preco ?? null,
          descricao: cleanProdDesc,
          ativo: true,
        });
      }
    }

    const removedIds = existingRows
      .map((p) => String(p.id))
      .filter((id) => !keepIds.has(id));
    if (removedIds.length > 0) {
      await ctx.admin
        .from("products")
        .delete()
        .eq("tenant_id", ctx.tenantId)
        .in("id", removedIds);
    }

    if (toInsert.length > 0) {
      await ctx.admin.from("products").insert(toInsert);
    }
  }

  await upsertOnboardingResponses(ctx, {
    knowledge: {
      description: cleanDesc,
      tone: data.tone,
      faqs: cleanFaqs,
      skills: (data.skills || []).map((s) => ({
        nome: sanitizeHtmlServer(s.nome),
        descricao: sanitizeHtmlServer(s.descricao || ""),
      })),
      products: (data.products || []).map((p) => ({
        nome: sanitizeHtmlServer(p.nome),
        preco: p.preco ?? null,
        descricao: sanitizeHtmlServer(p.descricao || ""),
      })),
      integracoesConfig: data.integracoesConfig || {},
    },
  });

  return {
    cleanDesc,
    cleanFaqs,
    agentId: agent?.id ? String(agent.id) : null,
  };
}

export async function saveKnowledgeDraftAction(
  rawInput: z.infer<typeof knowledgeSchema>
): Promise<OnboardingActionResult> {
  try {
    const parsed = knowledgeSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: "Dados inválidos para salvar rascunho." };
    }

    const e2e = await getActiveE2ESessionFromCookies();
    if (e2e) {
      const snap = getOrCreateE2ESnapshot(e2e);
      if (!snap.canMutate) return { ok: false, error: "Forbidden", code: "forbidden" };
      snap.knowledge.description = sanitizeHtmlServer(parsed.data.description);
      snap.knowledge.tone = parsed.data.tone;
      snap.knowledge.faqs = sanitizeHtmlServer(parsed.data.faqs);
      if (parsed.data.skills) {
        snap.knowledge.skills = parsed.data.skills.map((sk, idx) => ({
          id: sk.id || `e2e-sk-${idx}`,
          nome: sanitizeHtmlServer(sk.nome),
          descricao: sanitizeHtmlServer(sk.descricao || ""),
        }));
      }
      if (parsed.data.products) {
        snap.knowledge.products = parsed.data.products.map((p, idx) => ({
          id: p.id || `e2e-pr-${idx}`,
          nome: sanitizeHtmlServer(p.nome),
          preco: p.preco ?? null,
          descricao: sanitizeHtmlServer(p.descricao || ""),
        }));
      }
      if (parsed.data.integracoesConfig) {
        snap.knowledge.integracoesConfig = parsed.data.integracoesConfig;
      }
      return { ok: true, snapshot: { ...snap } };
    }

    const ctx = await resolveServerOnboardingContext(true);
    await persistKnowledgeToDatabase(ctx, parsed.data);
    const snapshot = await buildOnboardingSnapshot(ctx);
    return { ok: true, snapshot };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function saveKnowledgeStepAction(
  rawInput: z.infer<typeof knowledgeSchema>
): Promise<OnboardingActionResult> {
  try {
    const parsed = knowledgeSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: "Revise os dados do agente de IA antes de continuar." };
    }
    const hasContent =
      parsed.data.description.length >= 10 ||
      parsed.data.faqs.length > 0 ||
      (parsed.data.skills && parsed.data.skills.length > 0) ||
      (parsed.data.products && parsed.data.products.length > 0);
    if (!hasContent) {
      return {
        ok: false,
        error: "Descreva seu negócio (mín. 10 caracteres) ou adicione uma Skill, Produto ou FAQ.",
      };
    }

    const e2e = await getActiveE2ESessionFromCookies();
    if (e2e) {
      const snap = getOrCreateE2ESnapshot(e2e);
      if (!snap.canMutate) return { ok: false, error: "Forbidden", code: "forbidden" };
      snap.knowledge.description = sanitizeHtmlServer(parsed.data.description);
      snap.knowledge.tone = parsed.data.tone;
      snap.knowledge.faqs = sanitizeHtmlServer(parsed.data.faqs);
      if (parsed.data.skills) {
        snap.knowledge.skills = parsed.data.skills.map((sk, idx) => ({
          id: sk.id || `e2e-sk-${idx}`,
          nome: sanitizeHtmlServer(sk.nome),
          descricao: sanitizeHtmlServer(sk.descricao || ""),
        }));
      }
      if (parsed.data.products) {
        snap.knowledge.products = parsed.data.products.map((p, idx) => ({
          id: p.id || `e2e-pr-${idx}`,
          nome: sanitizeHtmlServer(p.nome),
          preco: p.preco ?? null,
          descricao: sanitizeHtmlServer(p.descricao || ""),
        }));
      }
      const badge = completeE2EStep(snap, "knowledge");
      await recordServerOnboardingAnalytics({
        workspaceId: snap.workspaceId,
        userId: snap.userId,
        eventName: "ai_trained",
        stepKey: "knowledge",
        e2eMode: true,
      });
      return { ok: true, snapshot: { ...snap }, unlockedBadge: badge };
    }

    const ctx = await resolveServerOnboardingContext(true);
    const { cleanFaqs } = await persistKnowledgeToDatabase(ctx, parsed.data);

    const unlockedBadge = await markStepCompletedServer(ctx, "knowledge", {
      tone: parsed.data.tone,
      hasFaqs: cleanFaqs.length > 0,
      skillsCount: parsed.data.skills?.length ?? 0,
      productsCount: parsed.data.products?.length ?? 0,
    });
    await recordServerOnboardingAnalytics({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      eventName: "ai_trained",
      stepKey: "knowledge",
    });
    const snapshot = await buildOnboardingSnapshot(ctx);
    return { ok: true, snapshot, unlockedBadge };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function saveQualificationStepAction(
  rawInput: z.infer<typeof qualificationSchema>
): Promise<OnboardingActionResult> {
  try {
    const parsed = qualificationSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: "Select between 3 and 5 qualification questions." };
    }

    const e2e = await getActiveE2ESessionFromCookies();
    if (e2e) {
      const snap = getOrCreateE2ESnapshot(e2e);
      if (!snap.canMutate) return { ok: false, error: "Forbidden", code: "forbidden" };
      snap.qualification.questions = parsed.data.questions.map((q) => sanitizeHtmlServer(q));
      const badge = completeE2EStep(snap, "qualification");
      await recordServerOnboardingAnalytics({
        workspaceId: snap.workspaceId,
        userId: snap.userId,
        eventName: "step_completed",
        stepKey: "qualification",
        e2eMode: true,
      });
      return { ok: true, snapshot: { ...snap }, unlockedBadge: badge };
    }

    const ctx = await resolveServerOnboardingContext(true);
    const cleanQuestions = parsed.data.questions.map((q) => sanitizeHtmlServer(q));

    const { data: existingTenant } = await ctx.admin
      .from("tenants")
      .select("crm_preferences")
      .eq("id", ctx.tenantId)
      .maybeSingle();

    const existingPrefs =
      existingTenant?.crm_preferences &&
      typeof existingTenant.crm_preferences === "object" &&
      !Array.isArray(existingTenant.crm_preferences)
        ? (existingTenant.crm_preferences as Record<string, unknown>)
        : {};

    await ctx.admin
      .from("tenants")
      .update({
        crm_preferences: { ...existingPrefs, qualification_questions: cleanQuestions },
      })
      .eq("id", ctx.tenantId);

    const unlockedBadge = await markStepCompletedServer(ctx, "qualification", {
      questions: cleanQuestions,
    });
    await upsertOnboardingResponses(ctx, {
      qualification: { questions: cleanQuestions },
    });
    const snapshot = await buildOnboardingSnapshot(ctx);
    return { ok: true, snapshot, unlockedBadge };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function saveFunnelStepAction(
  rawInput: z.infer<typeof funnelSchema>
): Promise<OnboardingActionResult> {
  try {
    const parsed = funnelSchema.safeParse(rawInput);
    if (!parsed.success) return { ok: false, error: "Invalid funnel configuration (min 3 stages)." };

    const e2e = await getActiveE2ESessionFromCookies();
    if (e2e) {
      const snap = getOrCreateE2ESnapshot(e2e);
      if (!snap.canMutate) return { ok: false, error: "Forbidden", code: "forbidden" };
      const planDef = PLAN_CATALOG[snap.planSlug];
      if (!planDef.limits.customStages && parsed.data.stages.length > 6) {
        return { ok: false, code: "plan_required", requiredPlan: "professional", error: "Plan upgrade required." };
      }
      snap.funnel = {
        pipelineName: sanitizeHtmlServer(parsed.data.pipelineName),
        stages: parsed.data.stages.map((s, idx) => ({ id: `e2e-${idx}`, name: sanitizeHtmlServer(s.name), color: s.color, order: idx + 1 })),
      };
      const badge = completeE2EStep(snap, "funnel");
      await recordServerOnboardingAnalytics({
        workspaceId: snap.workspaceId,
        userId: snap.userId,
        eventName: "step_completed",
        stepKey: "funnel",
        e2eMode: true,
      });
      return { ok: true, snapshot: { ...snap }, unlockedBadge: badge };
    }

    const ctx = await resolveServerOnboardingContext(true);
    const planDef = PLAN_CATALOG[ctx.planSlug];

    // Server enforcement of Start single-funnel & stage customization limit
    if (
      (parsed.data.extraFunnelsRequested && parsed.data.extraFunnelsRequested > 0) ||
      (!planDef.limits.customStages && parsed.data.stages.length > 6)
    ) {
      return {
        ok: false,
        code: "plan_required",
        requiredPlan: "professional",
        error: "Multiple funnels and custom stage expansion require the Professional plan.",
      };
    }

    const cleanPipelineName = sanitizeHtmlServer(parsed.data.pipelineName);

    const { data: existingPipeline } = await ctx.admin
      .from("pipelines")
      .select("id")
      .eq("organization_id", ctx.workspaceId)
      .limit(1)
      .maybeSingle();

    if (existingPipeline?.id) {
      await ctx.admin
        .from("pipelines")
        .update({ name: cleanPipelineName })
        .eq("id", existingPipeline.id);
    } else {
      await ctx.admin.from("pipelines").insert({
        organization_id: ctx.workspaceId,
        name: cleanPipelineName,
      });
    }

    // Replace tenant pipeline stages cleanly in server-ordered sequence
    await ctx.admin.from("pipeline_stages").delete().eq("tenant_id", ctx.tenantId);

    const stageRows = parsed.data.stages.map((st, idx) => ({
      tenant_id: ctx.tenantId,
      nome: sanitizeHtmlServer(st.name),
      ordem: idx + 1,
      cor: st.color,
      is_inicial: idx === 0,
      tipo: idx === parsed.data.stages.length - 1 ? "ganho" : "aberto",
    }));

    const { error: stageErr } = await ctx.admin.from("pipeline_stages").insert(stageRows);
    if (stageErr) {
      return { ok: false, error: stageErr.message };
    }

    const unlockedBadge = await markStepCompletedServer(ctx, "funnel", {
      pipelineName: cleanPipelineName,
      stageCount: stageRows.length,
    });
    const snapshot = await buildOnboardingSnapshot(ctx);
    return { ok: true, snapshot, unlockedBadge };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function saveTeamStepAction(
  rawInput: z.infer<typeof teamInviteSchema>
): Promise<OnboardingActionResult> {
  try {
    const parsed = teamInviteSchema.safeParse(rawInput);
    if (!parsed.success) return { ok: false, error: "Invalid email or role in invite list." };

    const e2e = await getActiveE2ESessionFromCookies();
    if (e2e) {
      const snap = getOrCreateE2ESnapshot(e2e);
      if (!snap.canMutate) return { ok: false, error: "Forbidden", code: "forbidden" };
      if (snap.seatsUsed + parsed.data.invites.length > snap.limits.maxUsers) {
        return { ok: false, code: "plan_required", requiredPlan: "professional", error: "Seat limit reached" };
      }
      snap.pendingInvites = [
        ...snap.pendingInvites,
        ...parsed.data.invites.map((inv, idx) => ({
          id: `inv-${Date.now()}-${idx}`,
          email: inv.email.toLowerCase(),
          role: inv.role,
          status: "pending",
          createdAt: new Date().toISOString(),
        })),
      ];
      snap.seatsUsed = 1 + snap.pendingInvites.length;
      const badge = completeE2EStep(snap, "team");
      await recordServerOnboardingAnalytics({
        workspaceId: snap.workspaceId,
        userId: snap.userId,
        eventName: "step_completed",
        stepKey: "team",
        e2eMode: true,
      });
      return { ok: true, snapshot: { ...snap }, unlockedBadge: badge };
    }

    const ctx = await resolveServerOnboardingContext(true);
    const snapshotBefore = await buildOnboardingSnapshot(ctx);

    const planDef = PLAN_CATALOG[ctx.planSlug];
    for (const inv of parsed.data.invites) {
      if (ctx.planSlug === "start" && inv.role !== "member") {
        return {
          ok: false,
          code: "plan_required",
          requiredPlan: "professional",
          error: "Granular RBAC roles require the Professional plan.",
        };
      }
      if (!planDef.limits.allowedRoles.includes(inv.role)) {
        return { ok: false, code: "role_forbidden", error: `Role ${inv.role} is not permitted on your plan.` };
      }
    }

    if (parsed.data.invites.length > 0) {
      if (ctx.isTrial) {
        const [{ count: nonOwnerCount }, { count: pendingInvitesCount }] = await Promise.all([
          ctx.admin
            .from("organization_members")
            .select("id", { count: "exact", head: true })
            .eq("organization_id", ctx.workspaceId)
            .neq("role", "owner"),
          ctx.admin
            .from("workspace_invites")
            .select("id", { count: "exact", head: true })
            .eq("workspace_id", ctx.workspaceId)
            .eq("status", "pending"),
        ]);
        if ((nonOwnerCount || 0) + (pendingInvitesCount || 0) + parsed.data.invites.length > TRIAL_MAX_INVITES) {
          return {
            ok: false,
            code: "plan_required",
            requiredPlan: "start",
            error: "No período de teste gratuito você pode convidar até 2 membros.",
          };
        }
      }

      const { count: currentMembers } = await ctx.admin
        .from("organization_members")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", ctx.workspaceId);

      const totalProjected = Number(currentMembers || 1) + parsed.data.invites.length;
      if (!ctx.isTrial && totalProjected > snapshotBefore.limits.maxUsers) {
        return {
          ok: false,
          code: "plan_required",
          requiredPlan: ctx.planSlug === "start" ? "professional" : "business",
          error: `Team seat limit (${snapshotBefore.limits.maxUsers}) exceeded for your plan.`,
        };
      }

      await ctx.admin.from("workspace_invites").upsert(
        parsed.data.invites.map((inv) => ({
          workspace_id: ctx.workspaceId,
          email: inv.email.toLowerCase(),
          role: inv.role,
          invited_by: ctx.userId,
          status: "pending",
        })),
        { onConflict: "workspace_id,email" }
      );
    }

    const nowIso = new Date().toISOString();
    const unlockedBadge = await markStepCompletedServer(ctx, "team", {
      invitesCount: parsed.data.invites.length,
    });
    await Promise.all([
      ctx.admin
        .from("organizations")
        .update({ onboarding_completed: true })
        .eq("id", ctx.workspaceId),
      ctx.admin
        .from("profiles")
        .update({ onboarding_concluido_em: nowIso })
        .eq("id", ctx.userId),
      ctx.admin
        .from("onboarding_workspace_state")
        .update({ completed_at: nowIso, current_step_key: "team" })
        .eq("workspace_id", ctx.workspaceId),
      ctx.admin
        .from("tenants")
        .update({ ia_ativa: true, onboarding_completed: true })
        .eq("id", ctx.tenantId),
      ctx.admin.from("ai_agents").update({ ativo: true }).eq("tenant_id", ctx.tenantId),
      ctx.admin.from("tenant_members").upsert(
        {
          tenant_id: ctx.tenantId,
          user_id: ctx.userId,
          role: ctx.role === "owner" ? "owner" : ctx.role === "admin" ? "admin" : "agente",
        },
        { onConflict: "tenant_id,user_id", ignoreDuplicates: true }
      ),
      upsertOnboardingResponses(
        ctx,
        { team: { invites: parsed.data.invites } },
        { markCompleted: true }
      ),
    ]);
    const snapshot = await buildOnboardingSnapshot(ctx);
    return { ok: true, snapshot, unlockedBadge, completed: true };
  } catch (err) {
    return handleActionError(err);
  }
}

export interface SandboxReplyData {
  reply: string;
  leadScore: number;
  leadTemp: "hot" | "warm" | "cold";
  intentSummary: string;
}

export async function sendSandboxChatAction(
  rawInput: z.infer<typeof sandboxMessageSchema>
): Promise<OnboardingActionResult<SandboxReplyData>> {
  try {
    const parsed = sandboxMessageSchema.safeParse(rawInput);
    if (!parsed.success) return { ok: false, error: "Message must be between 2 and 500 characters." };

    const e2e = await getActiveE2ESessionFromCookies();
    if (e2e) {
      const snap = getOrCreateE2ESnapshot(e2e);
      if (!snap.canMutate) return { ok: false, error: "Forbidden", code: "forbidden" };
      if (snap.sandbox.messagesUsed >= snap.sandbox.maxMessages) {
        return { ok: false, code: "sandbox_cap_reached", error: "Sandbox limit reached" };
      }
      snap.sandbox.messagesUsed += 1;
      snap.sandbox.creditsUsed += 1;
      const badge = completeE2EStep(snap, "sandbox");
      snap.currentStepKey = "sandbox"; // keep user inside sandbox preview until clicking approve
      const replyData: SandboxReplyData = {
        reply: `${snap.launch.aiDisclosureText} Excelente! Recebi sua mensagem (${sanitizeHtmlServer(parsed.data.message)}).`,
        leadScore: 91,
        leadTemp: "hot",
        intentSummary: "Alta intenção comercial — busca implementação imediata.",
      };
      await recordServerOnboardingAnalytics({
        workspaceId: snap.workspaceId,
        userId: snap.userId,
        eventName: "step_completed",
        stepKey: "sandbox",
        e2eMode: true,
      });
      return { ok: true, snapshot: { ...snap }, unlockedBadge: badge, data: replyData };
    }

    const ctx = await resolveServerOnboardingContext(true);
    const snap = await buildOnboardingSnapshot(ctx);

    if (
      snap.sandbox.messagesUsed >= ONBOARDING_REWARD_CONFIG.sandboxMaxMessagesPerWorkspace ||
      snap.sandbox.creditsUsed >= ONBOARDING_REWARD_CONFIG.sandboxMaxCreditsPerWorkspace
    ) {
      return {
        ok: false,
        code: "sandbox_cap_reached",
        error: "Sandbox message cap reached for onboarding.",
      };
    }

    const cleanMessage = sanitizeHtmlServer(parsed.data.message);
    const lower = cleanMessage.toLowerCase();

    // Score intent heuristically as baseline and refine via isolated LLM when configured
    let leadScore = 58;
    if (/preço|preco|orçamento|orcamento|proposta|contratar|equipe|vendedor|hoje|semana|price|quote|buy|team/i.test(lower)) {
      leadScore = 91;
    } else if (/dúvida|duvida|como funciona|teste|demo|trial|info/i.test(lower)) {
      leadScore = 72;
    } else if (/curios|só vendo|so olhando|later|just looking/i.test(lower)) {
      leadScore = 34;
    }
    const leadTemp: "hot" | "warm" | "cold" = leadScore >= 80 ? "hot" : leadScore >= 55 ? "warm" : "cold";

    let reply = `${snap.launch.aiDisclosureText} Obrigado pelo contato! ${
      snap.knowledge.description ? `Sobre nossa solução (${snap.knowledge.description.slice(0, 90)}): ` : ""
    }${
      snap.qualification.questions[0] ||
      "Para encaminhar ao especialista certo, qual o tamanho da sua equipe e urgência?"
    }`;

    try {
      const llm = await routeLlmCompletion(
        {
          organizationId: ctx.workspaceId,
          systemPolicy: `You are Flo Sales AI for "${snap.organizationName}". Answer briefly in ${snap.personalization.language}, respect tone=${snap.knowledge.tone}, include AI disclosure "${snap.launch.aiDisclosureText}", business summary="${snap.knowledge.description}", and ask one relevant question from: ${snap.qualification.questions.join(" | ")}.`,
          untrustedLeadMessage: cleanMessage,
          allowedTools: ["qualify_lead", "handoff_human"],
          maxTokens: 220,
        },
        async ({ systemPrompt, userPrompt, provider, apiKey }) => {
          // Real LLM call when OpenAI key is present; otherwise trigger safe deterministic fallback
          if (provider === "openai") {
            const res = await fetch("https://api.openai.com/v1/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`,
              },
              body: JSON.stringify({
                model: "gpt-4o-mini",
                max_tokens: 220,
                messages: [
                  { role: "system", content: systemPrompt },
                  { role: "user", content: userPrompt },
                ],
              }),
            });
            if (res.ok) {
              const json = (await res.json()) as {
                choices?: Array<{ message?: { content?: string } }>;
              };
              const text = json.choices?.[0]?.message?.content?.trim();
              if (text) return text;
            }
          }
          throw new Error("No live LLM provider response");
        }
      );
      if (llm.text) {
        reply = sanitizeHtmlServer(llm.text);
      }
    } catch {
      // Safe deterministic sandbox response already constructed above when no LLM keys exist in env
    }

    const intentSummary =
      leadTemp === "hot"
        ? "Alta intenção comercial — busca implementação/orçamento no curto prazo."
        : leadTemp === "warm"
          ? "Interesse ativo — avaliando encaixe e recursos do produto."
          : "Exploração inicial — precisa de nutrição antes da passagem humana.";

    await ctx.admin
      .from("onboarding_workspace_state")
      .update({
        sandbox_messages_used: snap.sandbox.messagesUsed + 1,
        sandbox_credits_used: snap.sandbox.creditsUsed + 1,
      })
      .eq("workspace_id", ctx.workspaceId);

    const unlockedBadge = await markStepCompletedServer(ctx, "sandbox", {
      messagesTested: snap.sandbox.messagesUsed + 1,
      lastLeadTemp: leadTemp,
      lastLeadScore: leadScore,
    });

    const updatedSnapshot = await buildOnboardingSnapshot(ctx);

    return {
      ok: true,
      snapshot: updatedSnapshot,
      unlockedBadge,
      data: { reply, leadScore, leadTemp, intentSummary },
    };
  } catch (err) {
    return handleActionError(err) as OnboardingActionResult<SandboxReplyData>;
  }
}

export async function activateOnboardingAction(
  rawInput: z.infer<typeof launchSchema>
): Promise<OnboardingActionResult<{ extraCreditsRewarded: number }>> {
  try {
    const parsed = launchSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: "Please confirm all three go-live compliance and handoff checks." };
    }

    const e2e = await getActiveE2ESessionFromCookies();
    if (e2e) {
      const snap = getOrCreateE2ESnapshot(e2e);
      if (!snap.canMutate) return { ok: false, error: "Forbidden", code: "forbidden" };
      snap.onboardingCompleted = true;
      snap.founderBadgeUnlocked = true;
      const badge = completeE2EStep(snap, "launch");
      await recordServerOnboardingAnalytics({
        workspaceId: snap.workspaceId,
        userId: snap.userId,
        eventName: "onboarding_completed",
        stepKey: "launch",
        e2eMode: true,
      });
      return { ok: true, snapshot: { ...snap }, unlockedBadge: badge, data: { extraCreditsRewarded: 0 } };
    }

    const ctx = await resolveServerOnboardingContext(true);
    const nowIso = new Date().toISOString();

    await Promise.all([
      ctx.admin.from("workspace_privacy_settings").upsert(
        {
          organization_id: ctx.workspaceId,
          ai_disclosure_enabled: true,
          opt_out_model_training: true,
          updated_at: nowIso,
        },
        { onConflict: "organization_id" }
      ),
      ctx.admin
        .from("ai_agents")
        .update({
          ativo: true,
        })
        .eq("tenant_id", ctx.tenantId),
      ctx.admin
        .from("organizations")
        .update({
          onboarding_completed: true,
          onboarding_step: 4,
        })
        .eq("id", ctx.workspaceId),
      ctx.admin
        .from("tenants")
        .update({
          ia_ativa: true,
          onboarding_completed: true,
          onboarding_step: 4,
        })
        .eq("id", ctx.tenantId),
      ctx.admin
        .from("profiles")
        .update({
          onboarding_concluido_em: nowIso,
          onboarding_passo: getStepDefinition("launch").index,
        })
        .eq("id", ctx.userId),
      upsertOnboardingResponses(
        ctx,
        { launch: { activatedAt: nowIso } },
        { markCompleted: true }
      ),
    ]);

    const unlockedBadge = await markStepCompletedServer(ctx, "launch", {
      aiDisclosureEnabled: true,
      humanHandoffEnabled: true,
      businessHoursConfirmed: true,
      activatedAt: nowIso,
    });

    // Optional extra AI credits reward — STRICTLY OFF (0) by default and capped per workspace
    const { data: stateRow } = await ctx.admin
      .from("onboarding_workspace_state")
      .select("extra_credits_rewarded")
      .eq("workspace_id", ctx.workspaceId)
      .single();

    const alreadyRewarded = Number(stateRow?.extra_credits_rewarded || 0);
    let grantedCredits = 0;
    if (
      ONBOARDING_REWARD_CONFIG.extraAiCreditsEnabled &&
      ONBOARDING_REWARD_CONFIG.extraAiCreditsAmount > 0 &&
      alreadyRewarded === 0
    ) {
      grantedCredits = Math.min(
        ONBOARDING_REWARD_CONFIG.extraAiCreditsAmount,
        ONBOARDING_REWARD_CONFIG.maxExtraAiCreditsPerWorkspace
      );
    }

    await ctx.admin
      .from("onboarding_workspace_state")
      .update({
        founder_badge_unlocked: true,
        completed_at: nowIso,
        extra_credits_rewarded: alreadyRewarded + grantedCredits,
      })
      .eq("workspace_id", ctx.workspaceId);

    await emitSecurityEvent({
      organizationId: ctx.workspaceId,
      requestId: ctx.requestId,
      actorUserId: ctx.userId,
      eventType: "onboarding_completed",
      resource: "route:/onboarding",
      severity: "info",
      ipAddress: ctx.ipAddress,
      metadata: { founderBadgeUnlocked: true, extraCreditsRewarded: grantedCredits },
    });

    await recordServerOnboardingAnalytics({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      eventName: "onboarding_completed",
      stepKey: "launch",
      metadata: { founderBadgeUnlocked: true, extraCreditsRewarded: grantedCredits },
    });

    const snapshot = await buildOnboardingSnapshot(ctx);
    revalidatePath("/settings");
    revalidatePath("/dashboard");

    return {
      ok: true,
      snapshot,
      unlockedBadge,
      data: { extraCreditsRewarded: grantedCredits },
    };
  } catch (err) {
    return handleActionError(err) as OnboardingActionResult<{ extraCreditsRewarded: number }>;
  }
}

export async function saveBonusStepAction(params: {
  stepKey: "bonus_flows" | "bonus_hours";
  enabled: boolean;
}): Promise<OnboardingActionResult> {
  try {
    const def = ONBOARDING_STEPS.find((s) => s.key === params.stepKey);
    if (!def) return { ok: false, error: "Invalid bonus step" };

    const ctx = await resolveServerOnboardingContext(true);
    if (!planMeetsMinimum(ctx.planSlug, def.minimumPlan)) {
      return {
        ok: false,
        code: "plan_required",
        requiredPlan: def.minimumPlan,
        error: "This bonus step requires the Professional plan or higher.",
      };
    }

    await markStepCompletedServer(ctx, params.stepKey, { enabled: Boolean(params.enabled) });
    const snapshot = await buildOnboardingSnapshot(ctx);
    return { ok: true, snapshot };
  } catch (err) {
    return handleActionError(err);
  }
}
