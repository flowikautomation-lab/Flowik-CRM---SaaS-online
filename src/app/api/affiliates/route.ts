import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { resolvePublicAppOrigin } from "@/lib/env";
import {
  DEFAULT_COMMISSION_RATE_BPS,
  generateReferralCode,
  normalizeReferralCode,
} from "@/lib/affiliates/commission";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

const enrollSchema = z.object({
  action: z.literal("enroll"),
  customCode: z.string().trim().max(24).optional(),
  pixKey: z.string().trim().max(140).optional(),
  pixKeyType: z.enum(["cpf", "cnpj", "email", "phone", "random"]).optional(),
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

const bodySchema = z.discriminatedUnion("action", [
  enrollSchema,
  updatePixSchema,
  payoutSchema,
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
        appOrigin,
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  const [referralsRes, commissionsRes, payoutsRes] = await Promise.all([
    admin
      .from("affiliate_referrals")
      .select("id, status, created_at")
      .eq("affiliate_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("affiliate_commissions")
      .select(
        "id, plan_slug, currency, sale_amount_cents, commission_rate_bps, commission_amount_cents, status, available_at, paid_at, created_at"
      )
      .eq("affiliate_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("affiliate_payouts")
      .select("id, amount_cents, currency, pix_key, pix_key_type, status, requested_at, paid_at, notes")
      .eq("affiliate_id", profile.id)
      .order("requested_at", { ascending: false })
      .limit(50),
  ]);

  const referrals = referralsRes.data || [];
  const commissions = commissionsRes.data || [];
  const payouts = payoutsRes.data || [];

  const nowMs = Date.now();
  let pendingCents = 0;
  let availableCents = 0;
  let paidOutCents = 0;

  for (const c of commissions) {
    if (c.status === "cancelled") continue;
    const amt = Number(c.commission_amount_cents || 0);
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

  return NextResponse.json(
    {
      enrolled: true,
      eligible: access.allowed,
      isSuperAdmin: access.isSuperAdmin,
      appOrigin,
      profile: {
        id: profile.id,
        referralCode: profile.referral_code,
        referralLink: `${appOrigin}/?ref=${encodeURIComponent(profile.referral_code)}`,
        commissionRateBps: Number(profile.commission_rate_bps ?? DEFAULT_COMMISSION_RATE_BPS),
        pixKey: profile.pix_key ?? "",
        pixKeyType: profile.pix_key_type ?? null,
        status: profile.status,
        totalClicks: Number(profile.total_clicks ?? 0),
        createdAt: profile.created_at,
      },
      metrics: {
        totalClicks: Number(profile.total_clicks ?? 0),
        totalSignups: referrals.length,
        totalConversions: referrals.filter((r) => r.status === "converted").length,
        pendingCents,
        availableCents: withdrawableCents,
        paidOutCents: paidOutCents + completedPayouts,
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

    const { data: userProfile } = await admin
      .from("profiles")
      .select("full_name, nome")
      .eq("id", userId)
      .maybeSingle();
    const seed =
      userProfile?.full_name ||
      userProfile?.nome ||
      userEmail?.split("@")[0] ||
      "FLW";
    const referralCode = requestedCode || generateReferralCode(seed);

    const { data: created, error } = await admin
      .from("affiliate_profiles")
      .insert({
        user_id: userId,
        organization_id: organizationId,
        referral_code: referralCode,
        commission_rate_bps: DEFAULT_COMMISSION_RATE_BPS,
        pix_key: parsed.data.pixKey || null,
        pix_key_type: parsed.data.pixKeyType || null,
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

    return NextResponse.json({ ok: true, profile: created }, { status: 201, headers: NO_STORE_HEADERS });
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
