import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PublicBookingClient, type PublicBookingConfig } from "./PublicBookingClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

function sanitizeSafeImgSrc(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
  } catch {
    return null;
  }
  return null;
}

export default async function PublicBookingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const cleanSlug = String(slug || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(cleanSlug)) {
    notFound();
  }

  const admin = createSupabaseAdminClient();
  if (!admin) notFound();

  const { data: link } = await admin
    .from("booking_links")
    .select(
      "slug, titulo, descricao, duracao_minutos, dias_semana, hora_inicio, hora_fim, accent_color, design, is_active, tenants(nome, proposal_settings)"
    )
    .eq("slug", cleanSlug)
    .eq("is_active", true)
    .maybeSingle();

  if (!link) notFound();

  const tenantObj = (Array.isArray(link.tenants) ? link.tenants[0] : link.tenants) as {
    nome?: string;
    proposal_settings?: Record<string, unknown> | null;
  } | null;
  const design = (link.design as Record<string, unknown> | null) || {};
  const pSet = tenantObj?.proposal_settings || {};
  const accentColor = String(design.accent_color || link.accent_color || "#0066FF");
  const primaryColor = String(design.primary_color || accentColor || "#0D0D12");
  const bgColor = String(design.bg_color || "#f8fafc");
  const companyName = String(design.company_name || pSet.company_name || tenantObj?.nome || "Flowik CRM");
  const logoUrl = sanitizeSafeImgSrc(design.logo_url) || sanitizeSafeImgSrc(pSet.logo_url);

  const config: PublicBookingConfig = {
    slug: String(link.slug),
    titulo: String(link.titulo),
    descricao: link.descricao ? String(link.descricao) : null,
    duracao_minutos: Number(link.duracao_minutos || 30),
    dias_semana: Array.isArray(link.dias_semana) ? link.dias_semana : [1, 2, 3, 4, 5],
    accent_color: accentColor,
    primary_color: primaryColor,
    bg_color: bgColor,
    company_name: companyName,
    logo_url: logoUrl,
    footer_text: design.footer_text ? String(design.footer_text) : "Agendamento inteligente via Flowik CRM",
    button_label: design.button_label ? String(design.button_label) : "Confirmar agendamento",
  };

  return <PublicBookingClient config={config} />;
}
