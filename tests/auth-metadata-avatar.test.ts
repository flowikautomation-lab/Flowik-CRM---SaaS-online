import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  MAX_AUTH_AVATAR_URL_LENGTH,
  sanitizeAvatarForAuthMetadata,
} from "../CRM - FLOWIK Automation/frontend/src/lib/avatar";

const ROOT = process.cwd();

describe("sanitizeAvatarForAuthMetadata", () => {
  it("rejects base64 data URIs regardless of casing", () => {
    expect(sanitizeAvatarForAuthMetadata("data:image/png;base64,iVBORw0KGgo=")).toBeNull();
    expect(sanitizeAvatarForAuthMetadata("DATA:image/jpeg;base64,/9j/4AAQ")).toBeNull();
    expect(sanitizeAvatarForAuthMetadata("  data:image/webp;base64,UklGR")).toBeNull();
  });

  it("rejects URLs longer than MAX_AUTH_AVATAR_URL_LENGTH", () => {
    const longUrl = `https://example.com/${"a".repeat(MAX_AUTH_AVATAR_URL_LENGTH)}`;
    expect(longUrl.length).toBeGreaterThan(MAX_AUTH_AVATAR_URL_LENGTH);
    expect(sanitizeAvatarForAuthMetadata(longUrl)).toBeNull();
  });

  it("rejects javascript: and non-HTTP(S) schemes", () => {
    expect(sanitizeAvatarForAuthMetadata("javascript:alert(1)")).toBeNull();
    expect(sanitizeAvatarForAuthMetadata("ftp://example.com/avatar.png")).toBeNull();
    expect(sanitizeAvatarForAuthMetadata("file:///etc/passwd")).toBeNull();
    expect(sanitizeAvatarForAuthMetadata("/local/avatar.png")).toBeNull();
  });

  it("allows valid short HTTP(S) URLs and trims surrounding whitespace", () => {
    const url = "https://lh3.googleusercontent.com/a/ACg8ocSampleAvatarUrl=s96-c";
    expect(sanitizeAvatarForAuthMetadata(url)).toBe(url);
    expect(sanitizeAvatarForAuthMetadata(`  ${url}  `)).toBe(url);
    expect(sanitizeAvatarForAuthMetadata("http://example.com/avatar.png")).toBe(
      "http://example.com/avatar.png"
    );
  });

  it("returns null for null, undefined, or empty strings", () => {
    expect(sanitizeAvatarForAuthMetadata(null)).toBeNull();
    expect(sanitizeAvatarForAuthMetadata(undefined)).toBeNull();
    expect(sanitizeAvatarForAuthMetadata("")).toBeNull();
    expect(sanitizeAvatarForAuthMetadata("   ")).toBeNull();
  });
});

describe("auth metadata avatar bloat guards", () => {
  it("UsuarioPage sanitizes avatar_url before calling supabase.auth.updateUser", () => {
    const source = readFileSync(
      path.join(ROOT, "CRM - FLOWIK Automation", "frontend", "src", "pages", "UsuarioPage.tsx"),
      "utf-8"
    );

    expect(source).toContain("sanitizeAvatarForAuthMetadata");
    expect(source).toContain("compressAvatarFile");

    const authUpdateMatch = source.match(/supabase\.auth\.updateUser\(\{[\s\S]*?\}\)/);
    expect(authUpdateMatch).not.toBeNull();
    const authUpdateBlock = authUpdateMatch![0];
    expect(authUpdateBlock).toContain("avatar_url: sanitizeAvatarForAuthMetadata(form.avatarUrl)");
    expect(authUpdateBlock).not.toMatch(/avatar_url:\s*form\.avatarUrl\b/);
  });

  it("AuthCard self-heals oversized or data: avatar_url before redirecting", () => {
    const source = readFileSync(
      path.join(ROOT, "src", "components", "auth", "AuthCard.tsx"),
      "utf-8"
    );

    const guardIndex = source.indexOf("avatar_url: null");
    const refreshIndex = source.indexOf("supabase.auth.refreshSession()");
    const redirectIndex = source.indexOf("window.location.replace(safeNext)");

    expect(guardIndex).toBeGreaterThan(-1);
    expect(refreshIndex).toBeGreaterThan(guardIndex);
    expect(redirectIndex).toBeGreaterThan(refreshIndex);
    expect(source).toMatch(/\/?\^data:\/i/);
    expect(source).toContain("512");
  });
});
