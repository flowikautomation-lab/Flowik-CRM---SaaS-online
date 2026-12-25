import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { Plus_Jakarta_Sans, Instrument_Serif, JetBrains_Mono, Syne, Inter_Tight } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/providers";
import { LOCALE_COOKIE_NAME, LOCALE_META, resolveInitialLocale } from "@/i18n/config";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  display: "swap",
  preload: false,
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  preload: false,
});

const syne = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
  preload: false,
});

const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const marketingUrl = process.env.NEXT_PUBLIC_MARKETING_URL || "https://flowik.online";

export const metadata: Metadata = {
  metadataBase: new URL(marketingUrl),
  title: {
    default: "FLOWIK CRM | AI-Powered Lead Qualification & Sales Automation",
    template: "%s | FLOWIK CRM",
  },
  description:
    "Stop chasing leads. Start closing smarter. FLOWIK CRM captures, organizes, qualifies, and converts leads with intelligent automation and AI.",
  alternates: {
    canonical: "/",
    languages: {
      en: "/",
      es: "/?lang=es",
      "pt-BR": "/?lang=pt-BR",
    },
  },
  openGraph: {
    type: "website",
    siteName: "FLOWIK CRM",
    title: "FLOWIK CRM | AI-Powered Lead Qualification & Sales Automation",
    description:
      "Meet the CRM that turns incoming leads into qualified opportunities through intelligent automation and AI.",
    url: marketingUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "FLOWIK CRM | AI-Powered Lead Qualification & Sales Automation",
    description:
      "Meet the CRM that turns incoming leads into qualified opportunities through intelligent automation and AI.",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Opt into dynamic rendering so Next.js 16 injects per-request CSP nonces and resolves geo locale.
  await connection();
  const [reqHeaders, cookieStore] = await Promise.all([headers(), cookies()]);
  const initialLocale = resolveInitialLocale({
    cookieLocale: cookieStore.get(LOCALE_COOKIE_NAME)?.value ?? null,
    countryCode:
      reqHeaders.get("cf-ipcountry") ?? reqHeaders.get("x-vercel-ip-country") ?? null,
    acceptLanguage: reqHeaders.get("accept-language"),
  });

  return (
    <html
      lang={LOCALE_META[initialLocale].htmlLang}
      className={`${plusJakarta.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable} ${syne.variable} ${interTight.variable} dark h-full`}
    >
      <body className="min-h-full flex flex-col bg-[#060609] text-[#F5F5F7] selection:bg-[#8B5CF6]/30 selection:text-white">
        <AppProviders initialLocale={initialLocale}>{children}</AppProviders>
      </body>
    </html>
  );
}
