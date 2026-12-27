import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { extractClientIp, verifyCsrfOrigin } from "@/lib/security/session";
import { resolvePublicAppOrigin } from "@/lib/env";
import {
  AFFILIATE_MEDALS,
  AFFILIATE_PLAQUES,
  AFFILIATE_TERMS_TEXT,
  AFFILIATE_TERMS_VERSION,
  computeAffiliateMedal,
  DEFAULT_COMMISSION_RATE_BPS,
  DEFAULT_TIER2_COMMISSION_RATE_BPS,
  generateReferralCode,
  normalizeReferralCode,
} from "@/lib/affiliates/commission";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

const enrollSchema = z.object({
  action: z.literal("enroll"),
  fullName: z.string().trim().min(3, "Informe seu nome completo.").max(140),
  documentNumber: z
    .string()
    .trim()
    .min(11, "Informe um CPF ou CNPJ válido para conformidade fiscal.")
    .max(24),
  whatsapp: z.string().trim().min(10, "Informe seu WhatsApp com DDD.").max(30),
  instagramOrChannel: z.string().trim().max(160).optional().or(z.literal("")),
  customCode: z.string().trim().max(24).optional().or(z.literal("")),
  pixKey: z.string().trim().max(140).optional().or(z.literal("")),
  pixKeyType: z.enum(["cpf", "cnpj", "email", "phone", "random"]).optional(),
  termsAccepted: z.literal(true, {
    message: "Você precisa ler e aceitar os Termos do Programa de Associados e a LGPD.",
  }),
});

const updatePixSchema = z.object({
  action: z.literal("update_pix"),
  pixKey: z.string().trim().min(3, "Informe uma chave PIX válida.").max(140),
  pixKeyType: z.enum(["cpf", "cnpj", "email", "phone", "random"]),
});

const payoutSchema = z.object({
  action: z.literal("request_payout"),
  amountCents: z.number().int().min(5000, "Saque mínimo de R$ 50,00."),
});

const claimRewardSchema = z.object({
  action: z.literal("claim_reward"),
  milestoneSlug: z.enum(["plaque_25", "plaque_50", "plaque_100"]),
  recipientName: z.string().trim().min(3, "Informe o nome do destinatário.").max(140),
  shippingAddress: z.string().trim().min(10, "Informe o endereço completo com CEP.").max(400),
});

const bodySchema = z.discriminatedUnion("action", [
  enrollSchema,
  updatePixSchema,
  payoutSchema,
  claimRewardSchema,
]);

async function checkPaidAccess(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  userId: string,
  organizationId: string
): Promise<{ allowed: boolean; isSuperAdmin: boolean }> {
  const [profileRes, subRes] = await Promise.all([
    admin.from("profiles").select("is_super_admin").eq("id", userId).maybeSingle(),
    admin
      .from("subscriptions")
      .select("status, read_only_mode")
      .eq("organization_id", organizationId)
      .maybeSingle(),
  ]);
  const isSuperAdmin = Boolean(profileRes.data?.is_super_admin);
  if (isSuperAdmin) return { allowed: true, isSuperAdmin: true };
  const allowed = subRes.data?.status === "active" && !subRes.data?.read_only_mode;
  return { allowed, isSuperAdmin: false };
}

export async function GET(request: NextRequest) {
  const auth = await authorizeWorkspaceRequest(request, "api:leads:read", { skipCsrf: true });
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Serviço indisponível." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const { userId, organizationId } = auth.ctx;
  const access = await checkPaidAccess(admin, userId, organizationId);
  const appOrigin = resolvePublicAppOrigin(request.nextUrl.origin).replace(/\/+$/, "");

  const { data: profile } = await admin
    .from("affiliate_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (!profile) {
    return NextResponse.json(
      {
        enrolled: false,
        eligible: access.allowed,
        isSuperAdmin: access.isSuperAdmin,
        defaultCommissionRateBps: DEFAULT_COMMISSION_RATE_BPS,
        defaultTier2CommissionRateBps: DEFAULT_TIER2_COMMISSION_RATE_BPS,
        termsVersion: AFFILIATE_TERMS_VERSION,
        termsText: AFFILIATE_TERMS_TEXT,
        medals: AFFILIATE_MEDALS,
        plaques: AFFILIATE_PLAQUES,
        appOrigin,
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  const [referralsRes, commissionsRes, payoutsRes, childrenRes, claimsRes] = await Promise.all([
    admin
      .from("affiliate_referrals")
      .select("id, status, created_at")
      .eq("affiliate_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(200),
    admin
      .from("affiliate_commissions")
      .select(
        "id, plan_slug, currency, sale_amount_cents, commission_rate_bps, commission_amount_cents, tier, status, available_at, paid_at, created_at"
      )
      .eq("affiliate_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(200),
    admin
      .from("affiliate_payouts")
      .select("id, amount_cents, currency, pix_key, pix_key_type, status, requested_at, paid_at, notes")
      .eq("affiliate_id", profile.id)
      .order("requested_at", { ascending: false })
      .limit(50),
    admin
      .from("affiliate_profiles")
      .select("id, referral_code, status, created_at")
      .eq("parent_affiliate_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("affiliate_reward_claims")
      .select("id, milestone_slug, recipient_name, status, tracking_code, created_at")
      .eq("affiliate_id", profile.id)
      .order("created_at", { ascending: false }),
  ]);

  const referrals = referralsRes.data || [];
  const commissions = commissionsRes.data || [];
  const payouts = payoutsRes.data || [];
  const subAffiliates = childrenRes.data || [];
  const rewardClaims = claimsRes.data || [];

  const nowMs = Date.now();
  let pendingCents = 0;
  let availableCents = 0;
  let paidOutCents = 0;
  let tier1Sales = 0;
  let tier2Sales = 0;
  let tier1EarningsCents = 0;
  let tier2EarningsCents = 0;

  for (const c of commissions) {
    if (c.status === "cancelled") continue;
    const amt = Number(c.commission_amount_cents || 0);
    const tier = Number(c.tier ?? 1);
    if (tier === 2) {
      tier2Sales += 1;
      tier2EarningsCents += amt;
    } else {
      tier1Sales += 1;
      tier1EarningsCents += amt;
    }

    if (c.status === "paid") {
      paidOutCents += amt;
    } else if (c.status === "approved" || Date.parse(String(c.available_at)) <= nowMs) {
      availableCents += amt;
    } else {
      pendingCents += amt;
    }
  }

  const reservedPayouts = payouts
    .filter((p) => p.status === "requested" || p.status === "processing")
    .reduce((sum, p) => sum + Number(p.amount_cents || 0), 0);
  const completedPayouts = payouts
    .filter((p) => p.status === "paid")
    .reduce((sum, p) => sum + Number(p.amount_cents || 0), 0);

  const withdrawableCents = Math.max(0, availableCents - reservedPayouts - completedPayouts);
  const directConversions = Math.max(
    tier1Sales,
    referrals.filter((r) => r.status === "converted").length
  );
  const totalSalesForRewards = directConversions + tier2Sales;
  const medalProgress = computeAffiliateMedal(totalSalesForRewards);

  return NextResponse.json(
    {
      enrolled: true,
      eligible: access.allowed,
      isSuperAdmin: access.isSuperAdmin,
      appOrigin,
      termsVersion: AFFILIATE_TERMS_VERSION,
      termsText: AFFILIATE_TERMS_TEXT,
      medals: AFFILIATE_MEDALS,
      plaques: AFFILIATE_PLAQUES,
      profile: {
        id: profile.id,
        referralCode: profile.referral_code,
        referralLink: `${appOrigin}/?ref=${encodeURIComponent(profile.referral_code)}`,
        commissionRateBps: Number(profile.commission_rate_bps ?? DEFAULT_COMMISSION_RATE_BPS),
        tier2CommissionRateBps: Number(
          profile.tier2_commission_rate_bps ?? DEFAULT_TIER2_COMMISSION_RATE_BPS
        ),
        fullName: profile.full_name ?? "",
        whatsapp: profile.whatsapp ?? "",
        instagramOrChannel: profile.instagram_or_channel ?? "",
        pixKey: profile.pix_key ?? "",
        pixKeyType: profile.pix_key_type ?? null,
        termsAcceptedAt: profile.terms_accepted_at ?? null,
        termsVersionAccepted: profile.terms_version ?? null,
        status: profile.status,
        totalClicks: Number(profile.total_clicks ?? 0),
        createdAt: profile.created_at,
      },
      metrics: {
        totalClicks: Number(profile.total_clicks ?? 0),
        totalSignups: referrals.length,
        totalConversions: directConversions,
        totalSalesForRewards,
        pendingCents,
        availableCents: withdrawableCents,
        paidOutCents: paidOutCents + completedPayouts,
      },
      tree: {
        subAffiliatesCount: subAffiliates.length,
        subAffiliates: subAffiliates.map((s) => ({
          id: s.id,
          referralCode: s.referral_code,
          status: s.status,
          createdAt: s.created_at,
        })),
        tier1Sales,
        tier2Sales,
        tier1EarningsCents,
        tier2EarningsCents,
      },
      gamification: {
        totalSales: totalSalesForRewards,
        currentMedal: medalProgress.current,
        nextMedal: medalProgress.next,
        progressPercent: medalProgress.progressPercent,
        rewardClaims,
      },
      referrals: referrals.map((r) => ({
        id: r.id,
        status: r.status,
        createdAt: r.created_at,
      })),
      commissions,
      payouts,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: NextRequest) {
  if (!verifyCsrfOrigin(request)) {
    return NextResponse.json(
      { error: "Origem inválida.", code: "csrf_rejected" },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const auth = await authorizeWorkspaceRequest(request, "api:leads:read");
  if (!auth.ok) return auth.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Corpo inválido." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = bodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Serviço indisponível." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const { userId, userEmail, organizationId } = auth.ctx;
  const access = await checkPaidAccess(admin, userId, organizationId);

  if (parsed.data.action === "enroll") {
    if (!access.allowed) {
      return NextResponse.json(
        {
          error:
            "O Programa de Associados é exclusivo para assinantes de planos pagos ou administradores.",
          code: "paid_plan_required",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const { data: existing } = await admin
      .from("affiliate_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ ok: true, profile: existing }, { headers: NO_STORE_HEADERS });
    }

    const requestedCode = parsed.data.customCode
      ? normalizeReferralCode(parsed.data.customCode)
      : null;
    if (parsed.data.customCode && !requestedCode) {
      return NextResponse.json(
        { error: "Use de 4 a 24 letras ou números no código de indicação." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // Automatically link 2-tier tree parent if this user originally signed up via another affiliate's link
    const { data: referralRow } = await admin
      .from("affiliate_referrals")
      .select("affiliate_id")
      .eq("referred_user_id", userId)
      .maybeSingle();

    let parentAffiliateId: string | null = null;
    if (referralRow?.affiliate_id) {
      const { data: parentCheck } = await admin
        .from("affiliate_profiles")
        .select("id, user_id")
        .eq("id", referralRow.affiliate_id)
        .eq("status", "active")
        .maybeSingle();
      if (parentCheck && parentCheck.user_id !== userId) {
        parentAffiliateId = parentCheck.id;
      }
    }

    const seed = parsed.data.fullName || userEmail?.split("@")[0] || "FLW";
    const referralCode = requestedCode || generateReferralCode(seed);
    const nowIso = new Date().toISOString();
    const clientIp = extractClientIp(request);
    const userAgent = (request.headers.get("user-agent") || "").slice(0, 300);

    const { data: created, error } = await admin
      .from("affiliate_profiles")
      .insert({
        user_id: userId,
        organization_id: organizationId,
        referral_code: referralCode,
        parent_affiliate_id: parentAffiliateId,
        commission_rate_bps: DEFAULT_COMMISSION_RATE_BPS,
        tier2_commission_rate_bps: DEFAULT_TIER2_COMMISSION_RATE_BPS,
        full_name: parsed.data.fullName,
        document_number: parsed.data.documentNumber.replace(/\D/g, ""),
        whatsapp: parsed.data.whatsapp.replace(/\D/g, ""),
        instagram_or_channel: parsed.data.instagramOrChannel || null,
        pix_key: parsed.data.pixKey || null,
        pix_key_type: parsed.data.pixKey ? parsed.data.pixKeyType || "email" : null,
        terms_version: AFFILIATE_TERMS_VERSION,
        terms_accepted_at: nowIso,
        terms_accepted_ip: clientIp,
        terms_accepted_user_agent: userAgent,
        status: "active",
      })
      .select("*")
      .single();

    if (error) {
      const msg =
        error.code === "23505"
          ? "Este código de indicação já está em uso. Escolha outro."
          : "Não foi possível ativar sua conta de associado.";
      return NextResponse.json(
        { error: msg },
        { status: error.code === "23505" ? 409 : 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { ok: true, profile: created },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  }

  const { data: profile } = await admin
    .from("affiliate_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (!profile) {
    return NextResponse.json(
      { error: "Você ainda não está inscrito no Programa de Associados." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (parsed.data.action === "update_pix") {
    const { error } = await admin
      .from("affiliate_profiles")
      .update({
        pix_key: parsed.data.pixKey,
        pix_key_type: parsed.data.pixKeyType,
      })
      .eq("id", profile.id);

    if (error) {
      return NextResponse.json(
        { error: "Não foi possível atualizar a chave PIX." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
  }

  if (parsed.data.action === "claim_reward") {
    const { milestoneSlug, recipientName, shippingAddress } = parsed.data;
    const milestone = AFFILIATE_PLAQUES.find((p) => p.slug === milestoneSlug);
    if (!milestone) {
      return NextResponse.json({ error: "Placa inválida." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const { count: validSalesCount } = await admin
      .from("affiliate_commissions")
      .select("id", { count: "exact", head: true })
      .eq("affiliate_id", profile.id)
      .neq("status", "cancelled");

    if ((validSalesCount ?? 0) < milestone.requiredSales) {
      return NextResponse.json(
        {
          error: `Você precisa de pelo menos ${milestone.requiredSales} vendas confirmadas para resgatar a ${milestone.title}.`,
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const { data: claim, error: claimErr } = await admin
      .from("affiliate_reward_claims")
      .insert({
        affiliate_id: profile.id,
        milestone_slug: milestone.slug,
        recipient_name: recipientName,
        shipping_address: shippingAddress,
        status: "requested",
      })
      .select("*")
      .single();

    if (claimErr) {
      const msg =
        claimErr.code === "23505"
          ? "Você já solicitou o envio desta placa."
          : "Não foi possível registrar a solicitação da placa.";
      return NextResponse.json(
        { error: msg },
        { status: claimErr.code === "23505" ? 409 : 500, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json({ ok: true, claim }, { status: 201, headers: NO_STORE_HEADERS });
  }

  // request_payout
  if (!profile.pix_key || !profile.pix_key_type) {
    return NextResponse.json(
      { error: "Cadastre sua chave PIX antes de solicitar o saque." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const [commRes, payRes] = await Promise.all([
    admin
      .from("affiliate_commissions")
      .select("commission_amount_cents, status, available_at")
      .eq("affiliate_id", profile.id),
    admin
      .from("affiliate_payouts")
      .select("amount_cents, status")
      .eq("affiliate_id", profile.id),
  ]);

  const nowMs = Date.now();
  const availableTotal = (commRes.data || [])
    .filter(
      (c) =>
        c.status !== "cancelled" &&
        c.status !== "paid" &&
        (c.status === "approved" || Date.parse(String(c.available_at)) <= nowMs)
    )
    .reduce((sum, c) => sum + Number(c.commission_amount_cents || 0), 0);

  const alreadyRequested = (payRes.data || [])
    .filter((p) => p.status === "requested" || p.status === "processing" || p.status === "paid")
    .reduce((sum, p) => sum + Number(p.amount_cents || 0), 0);

  const withdrawable = Math.max(0, availableTotal - alreadyRequested);
  if (parsed.data.amountCents > withdrawable) {
    return NextResponse.json(
      { error: "Valor solicitado excede o saldo disponível para saque." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { data: payout, error: pErr } = await admin
    .from("affiliate_payouts")
    .insert({
      affiliate_id: profile.id,
      amount_cents: parsed.data.amountCents,
      currency: "brl",
      pix_key: profile.pix_key,
      pix_key_type: profile.pix_key_type,
      status: "requested",
    })
    .select("*")
    .single();

  if (pErr) {
    return NextResponse.json(
      { error: "Não foi possível registrar a solicitação de saque." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ ok: true, payout }, { status: 201, headers: NO_STORE_HEADERS });
}
