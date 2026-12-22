import { describe, expect, it } from "vitest";
import {
  SIDEBAR_HOLD_MS,
  applySidebarOrder,
  reorderSlugs,
} from "../CRM - FLOWIK Automation/frontend/src/lib/sidebarOrder";

describe("sidebarOrder (hold > 3s to reorder)", () => {
  it("requires holding for 3000ms before unlocking drag reorder", () => {
    expect(SIDEBAR_HOLD_MS).toBe(3000);
  });

  it("applies custom order per group while preserving new/unknown items at the end", () => {
    const items = [
      { slug: "dashboard", label: "Dashboard" },
      { slug: "inbox", label: "Inbox" },
      { slug: "leads", label: "Leads" },
      { slug: "agenda", label: "Agenda" },
    ];
    const ordered = applySidebarOrder("PRINCIPAL", items, {
      PRINCIPAL: ["agenda", "dashboard", "obsolete-slug"],
    });
    expect(ordered.map((i) => i.slug)).toEqual(["agenda", "dashboard", "inbox", "leads"]);
  });

  it("reorders slugs accurately without mutating input array", () => {
    const base = ["dashboard", "inbox", "leads", "agenda"];
    const next = reorderSlugs(base, "dashboard", "leads");
    expect(next).toEqual(["inbox", "leads", "dashboard", "agenda"]);
    expect(base).toEqual(["dashboard", "inbox", "leads", "agenda"]);
    expect(reorderSlugs(base, "inbox", "inbox")).toBe(base);
    expect(reorderSlugs(base, "missing", "inbox")).toBe(base);
  });
});
