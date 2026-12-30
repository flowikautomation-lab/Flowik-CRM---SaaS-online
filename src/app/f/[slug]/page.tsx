import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PublicFormClient, type PublicFormConfig } from "./PublicFormClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default async function PublicLeadFormPage({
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
  if (!admin) {
    notFound();
  }

  const { data: form } = await admin
    .from("lead_forms")
    .select(
      "slug, title, subtitle, button_label, success_message, accent_color, background_style, card_style, fields, is_active"
    )
    .eq("slug", cleanSlug)
    .eq("is_active", true)
    .maybeSingle();

  if (!form) {
    notFound();
  }

  const config: PublicFormConfig = {
    slug: String(form.slug),
    title: String(form.title),
    subtitle: form.subtitle ? String(form.subtitle) : null,
    button_label: String(form.button_label || "Enviar"),
    success_message: String(form.success_message || "Recebemos seus dados!"),
    accent_color: String(form.accent_color || "#2563EB"),
    background_style: (["light", "dark", "gradient"].includes(String(form.background_style))
      ? form.background_style
      : "light") as PublicFormConfig["background_style"],
    card_style: (["elevated", "bordered", "minimal"].includes(String(form.card_style))
      ? form.card_style
      : "elevated") as PublicFormConfig["card_style"],
    fields: Array.isArray(form.fields) ? (form.fields as PublicFormConfig["fields"]) : [],
  };

  return <PublicFormClient form={config} />;
}
