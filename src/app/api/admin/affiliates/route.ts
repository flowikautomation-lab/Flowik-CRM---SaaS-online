import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const ALLOWED_RECEIPT_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const patchPayoutSchema = z.object({
  kind: z.literal("payout"),
  payoutId: z.string().uuid(),
  status: z.enum(["requested", "processing", "paid", "rejected"]),
  notes: z.string().trim().max(500).optional().nullable(),
  receiptBase64: z.string().max(8_000_000).optional().nullable(),
  receiptName: z.string().trim().max(180).optional().nullable(),
  receiptMime: z.string().trim().max(80).optional().nullable(),
});

const patchPlaqueSchema = z.object({
  kind: z.literal("plaque"),
  claimId: z.string().uuid().optional(),
  affiliateId: z.string().uuid().optional(),
  milestoneSlug: z.enum(["plaque_25", "plaque_50", "plaque_100"]).optional(),
  recipientName: z.string().trim().max(140).optional(),
  shippingAddress: z.string().trim().max(400).optional(),
  status: z.enum(["requested", "in_production", "shipped", "delivered"]),
  trackingCode: z.string().trim().max(120).optional().nullable(),
});

const patchSchema = z.discriminatedUnion("kind", [patchPayoutSchema, patchPlaqueSchema]);

type AdminClient = NonNullable<ReturnType<typeof createSupabaseAdminClient>>;

async function assertSuperAdmin(admin: AdminClient, userId: string): Promise<boolean> {
  const { data } = await admin
    .from("profiles")
    .select("is_super_admin")
    .eq("id", userId)
    .maybeSingle();
  return Boolean(data?.is_super_admin);
}

async function signReceipt(admin: AdminClient, path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  try {
    const { data } = await admin.storage.from("affiliate-receipts").createSignedUrl(path, 3600);
    return data?.signedUrl || null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const auth = await authorizeWorkspaceRequest(request, "api:leads:read", { skipCsrf: true });
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "db_unavailable" }, { status: 503, headers: NO_STORE_HEADERS });
  }

  if (!(await assertSuperAdmin(admin, auth.ctx.userId))) {
    return NextResponse.json({ error: "Acesso restrito ao Super Admin." }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const [affiliatesRes, payoutsRes, claimsRes, commissionsRes] = await Promise.all([
    admin
      .from("affiliate_profiles")
      .select(
        "id, user_id, referral_code, full_name, document_number, whatsapp, shipping_address, pix_key, pix_key_type, status, total_clicks, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(300),
    admin
      .from("affiliate_payouts")
      .select(
        "id, affiliate_id, amount_cents, currency, pix_key, pix_key_type, status, requested_at, paid_at, notes, receipt_url, receipt_name"
      )
      .order("requested_at", { ascending: false })
      .limit(200),
    admin
      .from("affiliate_reward_claims")
      .select(
        "id, affiliate_id, milestone_slug, recipient_name, shipping_address, status, tracking_code, created_at, updated_at"
      )
      .order("created_at", { ascending: false })
      .limit(200),
    admin
      .from("affiliate_commissions")
      .select("affiliate_id, tier, commission_amount_cents, status")
      .neq("status", "cancelled")
      .limit(1000),
  ]);

  const affiliateMap = new Map<string, Record<string, unknown>>();
  for (const aff of affiliatesRes.data || []) {
    affiliateMap.set(String(aff.id), aff as Record<string, unknown>);
  }

  const salesByAffiliate = new Map<string, { sales: number; totalCents: number }>();
  for (const c of commissionsRes.data || []) {
    const id = String(c.affiliate_id);
    const cur = salesByAffiliate.get(id) || { sales: 0, totalCents: 0 };
    cur.sales += 1;
    cur.totalCents += Number(c.commission_amount_cents || 0);
    salesByAffiliate.set(id, cur);
  }

  const payouts = await Promise.all(
    (payoutsRes.data || []).map(async (p) => {
      const aff = affiliateMap.get(String(p.affiliate_id));
      return {
        ...p,
        affiliate_name: (aff?.full_name as string) || (aff?.referral_code as string) || "Associado",
        affiliate_code: (aff?.referral_code as string) || "",
        affiliate_whatsapp: (aff?.whatsapp as string) || "",
        affiliate_document: (aff?.document_number as string) || "",
        receipt_signed_url: await signReceipt(admin, p.receipt_url),
      };
    })
  );

  const plaques = (claimsRes.data || []).map((cl) => {
    const aff = affiliateMap.get(String(cl.affiliate_id));
    const stats = salesByAffiliate.get(String(cl.affiliate_id)) || { sales: 0, totalCents: 0 };
    return {
      ...cl,
      affiliate_name: (aff?.full_name as string) || cl.recipient_name,
      affiliate_code: (aff?.referral_code as string) || "",
      affiliate_whatsapp: (aff?.whatsapp as string) || "",
      total_sales: stats.sales,
    };
  });

  const affiliates = (affiliatesRes.data || []).map((aff) => {
    const stats = salesByAffiliate.get(String(aff.id)) || { sales: 0, totalCents: 0 };
    return {
      ...aff,
      total_sales: stats.sales,
      total_commission_cents: stats.totalCents,
    };
  });

  return NextResponse.json(
    {
      payouts,
      plaques,
      affiliates,
      summary: {
        totalAffiliates: affiliates.length,
        pendingPayoutsCount: payouts.filter((p) => p.status === "requested" || p.status === "processing").length,
        pendingPayoutsCents: payouts
          .filter((p) => p.status === "requested" || p.status === "processing")
          .reduce((s, p) => s + Number(p.amount_cents || 0), 0),
        openPlaquesCount: plaques.filter((p) => p.status !== "delivered").length,
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function PATCH(request: NextRequest) {
  if (!verifyCsrfOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const auth = await authorizeWorkspaceRequest(request, "api:leads:read");
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "db_unavailable" }, { status: 503, headers: NO_STORE_HEADERS });
  }

  if (!(await assertSuperAdmin(admin, auth.ctx.userId))) {
    return NextResponse.json({ error: "Acesso restrito ao Super Admin." }, { status: 403, headers: NO_STORE_HEADERS });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (parsed.data.kind === "payout") {
    const { payoutId, status, notes, receiptBase64, receiptName, receiptMime } = parsed.data;
    const updateData: Record<string, unknown> = {
      status,
      ...(notes !== undefined ? { notes: notes || null } : {}),
      ...(status === "paid" ? { paid_at: new Date().toISOString() } : {}),
    };

    if (receiptBase64) {
      const dataUrlMatch = receiptBase64.match(/^data:([^;]+);base64,(.+)$/);
      const mime = (dataUrlMatch?.[1] || receiptMime || "application/pdf").toLowerCase().trim();
      const rawB64 = dataUrlMatch?.[2] || receiptBase64;
      if (!ALLOWED_RECEIPT_MIMES.has(mime)) {
        return NextResponse.json(
          { error: "Formato de comprovante não permitido. Use PDF, PNG, JPG ou WEBP." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const buffer = Buffer.from(rawB64, "base64");
      if (buffer.byteLength === 0 || buffer.byteLength > MAX_RECEIPT_BYTES) {
        return NextResponse.json(
          { error: "Comprovante inválido ou maior que 5 MB." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const ext =
        mime === "application/pdf"
          ? "pdf"
          : mime === "image/png"
            ? "png"
            : mime === "image/webp"
              ? "webp"
              : "jpg";
      const safeFileName = (receiptName || `comprovante-${payoutId.slice(0, 8)}.${ext}`)
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(0, 120);
      const storagePath = `payouts/${payoutId}/${Date.now()}-${safeFileName}`;

      const { error: uploadErr } = await admin.storage
        .from("affiliate-receipts")
        .upload(storagePath, buffer, {
          contentType: mime,
          upsert: true,
        });

      if (uploadErr) {
        return NextResponse.json(
          { error: `Erro ao anexar comprovante: ${uploadErr.message}` },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      updateData.receipt_url = storagePath;
      updateData.receipt_name = safeFileName;
    }

    const { data: updated, error } = await admin
      .from("affiliate_payouts")
      .update(updateData)
      .eq("id", payoutId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
    }

    return NextResponse.json(
      {
        ok: true,
        payout: {
          ...updated,
          receipt_signed_url: await signReceipt(admin, updated.receipt_url),
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  // kind === "plaque"
  const { claimId, affiliateId, milestoneSlug, recipientName, shippingAddress, status, trackingCode } =
    parsed.data;
  const nowIso = new Date().toISOString();

  if (claimId) {
    const { data: updated, error } = await admin
      .from("affiliate_reward_claims")
      .update({
        status,
        ...(trackingCode !== undefined ? { tracking_code: trackingCode || null } : {}),
        ...(shippingAddress ? { shipping_address: shippingAddress } : {}),
        updated_at: nowIso,
      })
      .eq("id", claimId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ ok: true, plaque: updated }, { headers: NO_STORE_HEADERS });
  }

  if (!affiliateId || !milestoneSlug) {
    return NextResponse.json(
      { error: "Informe o ID do pedido de placa ou o associado e marco." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { data: affRow } = await admin
    .from("affiliate_profiles")
    .select("full_name, shipping_address, referral_code")
    .eq("id", affiliateId)
    .maybeSingle();

  const { data: created, error: createErr } = await admin
    .from("affiliate_reward_claims")
    .upsert(
      {
        affiliate_id: affiliateId,
        milestone_slug: milestoneSlug,
        recipient_name: recipientName || affRow?.full_name || affRow?.referral_code || "Associado",
        shipping_address: shippingAddress || affRow?.shipping_address || "Endereço a confirmar",
        status,
        tracking_code: trackingCode || null,
        updated_at: nowIso,
      },
      { onConflict: "affiliate_id,milestone_slug" }
    )
    .select("*")
    .single();

  if (createErr) {
    return NextResponse.json({ error: createErr.message }, { status: 500, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ ok: true, plaque: created }, { headers: NO_STORE_HEADERS });
}
