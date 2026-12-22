import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripeServerClient } from "@/lib/stripe/server";
import { readServerEnv, resolvePublicAppOrigin } from "@/lib/env";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { checkRateLimit, buildRateLimitResponse } from "@/lib/security/rate-limit";
import { emitSecurityEvent } from "@/lib/security/audit";

export async function POST(req: NextRequest) {
  try {
    const authz = await authorizeWorkspaceRequest(req, "api:billing:manage", {
      requireReauth: readServerEnv("FLOWIK_ENFORCE_STRICT_REAUTH") === "true",
    });
    if (!authz.ok) {
      return authz.response;
    }

    const rl = await checkRateLimit("api", `billing-portal:${authz.ctx.userId}`, { limit: 15, windowSeconds: 60 });
    if (!rl.allowed) {
      return buildRateLimitResponse(rl);
    }

    const admin = createSupabaseAdminClient();
    const stripe = getStripeServerClient();

    if (!admin || !stripe) {
      return NextResponse.json(
        { error: "Billing portal requires Supabase and Stripe configuration." },
        { status: 503 }
      );
    }

    const { data: stripeCustomer } = await admin
      .from("stripe_customers")
      .select("stripe_customer_id")
      .eq("organization_id", authz.ctx.organizationId)
      .maybeSingle();

    if (!stripeCustomer?.stripe_customer_id) {
      return NextResponse.json(
        { error: "No Stripe customer associated with this organization." },
        { status: 404 }
      );
    }

    const origin = resolvePublicAppOrigin(req.nextUrl.origin);

    const session = await stripe.billingPortal.sessions.create({
      customer: stripeCustomer.stripe_customer_id,
      return_url: `${origin}/crm/configuracoes?tab=billing`,
    });

    await emitSecurityEvent({
      organizationId: authz.ctx.organizationId,
      requestId: authz.ctx.requestId,
      actorUserId: authz.ctx.userId,
      eventType: "billing_portal_opened",
      resource: "api:billing:write",
      severity: "info",
      ipAddress: authz.ctx.ipAddress,
    });

    return NextResponse.json({ portalUrl: session.url });
  } catch (err) {
    const obj = err && typeof err === "object" ? (err as { code?: unknown; param?: unknown; message?: unknown }) : null;
    const message =
      obj && typeof obj.message === "string"
        ? obj.message
        : err instanceof Error
        ? err.message
        : "Failed to create portal session";
    const isMissingCustomer =
      /no such customer/i.test(message) ||
      (obj?.code === "resource_missing" && typeof obj?.param === "string" && /customer/i.test(obj.param));

    if (isMissingCustomer) {
      return NextResponse.json(
        {
          error:
            "O cliente Stripe vinculado a este workspace pertence a outro modo ou conta (Teste vs Produção). Inicie um novo checkout após alinhar STRIPE_SECRET_KEY.",
          code: "stripe_customer_mode_mismatch",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
