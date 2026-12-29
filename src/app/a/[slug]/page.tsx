import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PublicBookingClient, type PublicBookingConfig } from "./PublicBookingClient";

export const dynamic = "force-dynamic";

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
      "slug, titulo, descricao, duracao_minutos, dias_semana, hora_inicio, hora_fim, accent_color, is_active, tenants(nome)"
    )
    .eq("slug", cleanSlug)
    .eq("is_active", true)
    .maybeSingle();

  if (!link) notFound();

  const tenantObj = Array.isArray(link.tenants) ? link.tenants[0] : link.tenants;
  const config: PublicBookingConfig = {
    slug: String(link.slug),
    titulo: String(link.titulo),
    descricao: link.descricao ? String(link.descricao) : null,
    duracao_minutos: Number(link.duracao_minutos || 30),
    dias_semana: Array.isArray(link.dias_semana) ? link.dias_semana : [1, 2, 3, 4, 5],
    accent_color: String(link.accent_color || "#0066FF"),
    company_name: (tenantObj as { nome?: string } | null)?.nome || "Flowik CRM",
  };

  return <PublicBookingClient config={config} />;
}
