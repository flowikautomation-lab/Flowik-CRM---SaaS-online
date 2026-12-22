import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function BillingRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const params = new URLSearchParams();
  params.set("tab", "billing");

  for (const key of ["checkout", "checkout_plan", "billing", "addon"]) {
    const val = sp[key];
    if (typeof val === "string" && val.trim()) {
      params.set(key, val.trim());
    }
  }

  redirect(`/crm/configuracoes?${params.toString()}`);
}
