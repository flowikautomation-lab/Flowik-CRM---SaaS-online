import type { MetadataRoute } from "next";
import { readServerEnv, resolvePublicAppOrigin } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = resolvePublicAppOrigin(
    readServerEnv("NEXT_PUBLIC_MARKETING_URL") ||
      readServerEnv("NEXT_PUBLIC_APP_URL") ||
      "https://flowik.online"
  ).replace(/\/+$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/pricing", "/features", "/privacy", "/terms", "/privacidade-extensoes"],
        disallow: [
          "/api/",
          "/auth/",
          "/p/",
          "/a/",
          "/f/",
          "/propostas/",
          "/crm",
          "/crm/",
          "/admin",
          "/admin/",
          "/dev",
          "/dev/",
          "/convite",
          "/login",
          "/register",
          "/dashboard",
          "/onboarding",
          "/settings",
          "/settings/",
          "/billing",
          "/inbox",
          "/leads",
          "/pipeline",
          "/activities",
          "/flows",
          "/assistant",
          "/team",
          "/reports",
          "/audit",
          "/hours",
          "/integrations",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
