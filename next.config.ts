import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

initOpenNextCloudflareForDev();

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
    ],
  },
  async redirects() {
    return [
      {
        source: "/crm/login",
        destination: "/login",
        permanent: false,
      },
      {
        source: "/contact",
        destination: "/ai",
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/crm",
          destination: "/crm/index.html",
        },
        {
          source: "/crm/:path((?!assets/|.*\\..*).*)",
          destination: "/crm/index.html",
        },
      ],
    };
  },
};

export default nextConfig;
