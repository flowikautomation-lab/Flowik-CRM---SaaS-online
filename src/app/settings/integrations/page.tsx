import { redirect } from "next/navigation";

/**
 * Redirects /settings/integrations (including OAuth callback flags like ?tiktok=connected)
 * directly to the active CRM SPA Integrations screen.
 */
export default async function SettingsIntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") qs.set(key, value);
    else if (Array.isArray(value) && typeof value[0] === "string") qs.set(key, value[0]);
  }
  const suffix = qs.toString();
  redirect(`/crm/integracoes${suffix ? `?${suffix}` : ""}`);
}
