/**
 * Strict SSRF defense-in-depth guard for external media URLs (e.g., WhatsApp contact avatars).
 * Only allows public HTTPS domain names without embedded credentials, rejecting localhost,
 * internal suffixes, and all raw IPv4/IPv6 literals.
 */
export function isSafeExternalMediaUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  if (!host || !host.includes(".")) return false;

  // Reject localhost and internal/reserved domains
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".home.arpa")
  ) {
    return false;
  }

  // Reject any raw IPv6 literal (URL.hostname wraps IPv6 in brackets or contains ':')
  if (host.includes(":") || host.startsWith("[") || host.endsWith("]")) {
    return false;
  }

  // Reject any raw IPv4 literal (blocks loopback, RFC1918, link-local/metadata, CGNAT, 0.0.0.0)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return false;
  }

  return true;
}
