import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_MARKETING_URL || "https://crm.flowik.com";
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/pricing", "/features", "/privacy", "/terms"],
        disallow: [
          "/dashboard",
          "/leads",
          "/pipeline",
          "/activities",
          "/settings",
          "/billing",
          "/onboarding",
          "/auth/",
          "/api/",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
