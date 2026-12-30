import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readServerEnv } from "@/lib/env";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

const bodySchema = z.object({
  url: z.string().trim().min(4).max(2048),
});

const SHORTENERS = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "goo.gl",
  "rb.gy",
  "is.gd",
  "cutt.ly",
  "shorturl.at",
  "ow.ly",
  "rebrand.ly",
]);

const RISKY_TLDS = [".zip", ".mov", ".tk", ".ml", ".ga", ".cf", ".gq", ".xyz", ".top", ".click", ".loan"];
const PHISH_PATTERNS = [
  /login[-_.]/i,
  /verify[-_.]/i,
  /secure[-_.]/i,
  /update[-_.]account/i,
  /pix[-_.]premio/i,
  /receita[-_.]federal/i,
  /bradesco[-_.]/i,
  /itau[-_.]/i,
  /nubank[-_.]/i,
  /caixa[-_.]/i,
  /santander[-_.]/i,
];

function isPrivateOrIpHost(host: string): boolean {
  const h = host.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return true;
  if (h.startsWith("[") && h.endsWith("]")) return true;
  return false;
}

export async function POST(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401, headers: NO_STORE_HEADERS });

  const rl = await checkRateLimit("api", `scan_link:${user.id}`, {
    limit: 30,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Muitas verificações de link. Tente novamente em instantes.");
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { safe: false, level: "blocked", reasons: ["URL inválida."] },
      { headers: NO_STORE_HEADERS }
    );
  }

  let u: URL;
  try {
    const raw = parsed.data.url.startsWith("http://") || parsed.data.url.startsWith("https://")
      ? parsed.data.url
      : `https://${parsed.data.url}`;
    u = new URL(raw);
  } catch {
    return NextResponse.json({ safe: false, level: "blocked", reasons: ["Formato de link inválido."] });
  }

  if (u.protocol !== "https:" && u.protocol !== "http:") {
    return NextResponse.json({ safe: false, level: "blocked", reasons: ["Protocolo perigoso bloqueado."] });
  }

  const host = u.hostname.toLowerCase();
  const reasons: string[] = [];
  let level: "safe" | "warning" | "blocked" = "safe";

  if (u.protocol === "http:") {
    reasons.push("Conexão sem HTTPS (não criptografada).");
    level = "warning";
  }
  if (isPrivateOrIpHost(host)) {
    reasons.push("Endereço IP ou host interno suspeito.");
    level = "blocked";
  }
  if (host.includes("xn--")) {
    reasons.push("Domínio com caracteres internacionais (possível spoofing/punycode).");
    level = "warning";
  }
  if (SHORTENERS.has(host)) {
    reasons.push("Link encurtado: o destino final não pode ser confirmado antes de abrir.");
    if (level === "safe") level = "warning";
  }
  if (RISKY_TLDS.some((tld) => host.endsWith(tld))) {
    reasons.push("Extensão de domínio com alto índice de golpes.");
    if (level === "safe") level = "warning";
  }
  if (PHISH_PATTERNS.some((re) => re.test(u.href))) {
    reasons.push("Padrão de texto semelhante a páginas de phishing.");
    level = "warning";
  }
  if (u.username || u.password) {
    reasons.push("URL contém credenciais embutidas (técnica comum de golpe).");
    level = "blocked";
  }

  // Optional live Google Safe Browsing check when key is configured
  const gsbKey = readServerEnv("GOOGLE_SAFE_BROWSING_KEY");
  if (gsbKey && level !== "blocked") {
    try {
      const gsbRes = await fetch(
        `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(gsbKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client: { clientId: "flowik-crm", clientVersion: "1.0" },
            threatInfo: {
              threatTypes: ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"],
              platformTypes: ["ANY_PLATFORM"],
              threatEntryTypes: ["URL"],
              threatEntries: [{ url: u.toString() }],
            },
          }),
          signal: AbortSignal.timeout(4_500),
        }
      );
      if (gsbRes.ok) {
        const gj = (await gsbRes.json().catch(() => ({}))) as { matches?: unknown[] };
        if (Array.isArray(gj.matches) && gj.matches.length > 0) {
          reasons.push("Link listado como ameaça pelo Google Safe Browsing.");
          level = "blocked";
        }
      }
    } catch {
      // keep heuristic scan result
    }
  }

  return NextResponse.json(
    {
      ok: true,
      url: u.toString(),
      hostname: host,
      safe: level === "safe",
      level,
      reasons,
    },
    { headers: NO_STORE_HEADERS }
  );
}
