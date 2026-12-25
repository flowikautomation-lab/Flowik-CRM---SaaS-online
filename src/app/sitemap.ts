import type { MetadataRoute } from "next";
import { readServerEnv, resolvePublicAppOrigin } from "@/lib/env";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = resolvePublicAppOrigin(
    readServerEnv("NEXT_PUBLIC_MARKETING_URL") ||
      readServerEnv("NEXT_PUBLIC_APP_URL") ||
      "https://flowik.online"
  ).replace(/\/+$/, "");
  const lastModified = new Date();

  return [
    { url: `${baseUrl}/`, lastModified, changeFrequency: "weekly", priority: 1.0 },
    { url: `${baseUrl}/pricing`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/security`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/privacy`, lastModified, changeFrequency: "monthly", priority: 0.3 },
    { url: `${baseUrl}/terms`, lastModified, changeFrequency: "monthly", priority: 0.3 },
    { url: `${baseUrl}/dpa`, lastModified, changeFrequency: "monthly", priority: 0.3 },
    {
      url: `${baseUrl}/privacidade-extensoes`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];
}
