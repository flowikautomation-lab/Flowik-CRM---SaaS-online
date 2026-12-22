import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  ASSISTANT_WEEKLY_CHAR_LIMITS,
  getAssistantWeeklyCharLimit,
} from "@config/plans";

const root = process.cwd();

describe("Assistente Flowik approval flow, quotas, Framer Motion & Activities realtime", () => {
  it("computes weekly assistant character quotas per plan", () => {
    expect(ASSISTANT_WEEKLY_CHAR_LIMITS.trial).toBe(1000);
    expect(ASSISTANT_WEEKLY_CHAR_LIMITS.start).toBe(5000);
    expect(ASSISTANT_WEEKLY_CHAR_LIMITS.professional).toBe(25000);
    expect(ASSISTANT_WEEKLY_CHAR_LIMITS.business).toBe(100000);

    expect(getAssistantWeeklyCharLimit("business", true)).toBe(1000);
    expect(getAssistantWeeklyCharLimit("starter", false)).toBe(5000);
    expect(getAssistantWeeklyCharLimit("start", false)).toBe(5000);
    expect(getAssistantWeeklyCharLimit("professional", false)).toBe(25000);
    expect(getAssistantWeeklyCharLimit("business", false)).toBe(100000);
    expect(getAssistantWeeklyCharLimit(null, false)).toBe(1000);
  });

  it("enforces Permitir/Não quero approval before CRM writes in crm-ai-assistant", () => {
    const fn = fs.readFileSync(
      path.join(root, "CRM - FLOWIK Automation/supabase/functions/crm-ai-assistant/index.ts"),
      "utf8"
    );
    expect(fn).toContain("pending_approval");
    expect(fn).toContain("approve_action");
    expect(fn).toContain("reject_action");
    expect(fn).toContain("p_tenant_id: tenantId");
    expect(fn).toContain("user_message: userRow");
  });

  it("defines Framer Motion thinking phases and top-to-bottom reveal", () => {
    const motionSrc = fs.readFileSync(
      path.join(
        root,
        "CRM - FLOWIK Automation/frontend/src/components/assistant/AssistantMotion.tsx"
      ),
      "utf8"
    );
    expect(motionSrc).toContain("framer-motion");
    expect(motionSrc).toContain("Pensando...");
    expect(motionSrc).toContain("Otimizando...");
    expect(motionSrc).toContain("Automatizando...");
    expect(motionSrc).toContain("Digitando...");
    expect(motionSrc).toContain("clipPath");
  });

  it("syncs Activities sidebar badge immediately on resolve and enables Realtime publication", () => {
    const activitiesPage = fs.readFileSync(
      path.join(root, "CRM - FLOWIK Automation/frontend/src/pages/ActivitiesPage.tsx"),
      "utf8"
    );
    const notifHook = fs.readFileSync(
      path.join(root, "CRM - FLOWIK Automation/frontend/src/hooks/useMessageNotifications.ts"),
      "utf8"
    );
    const migration = fs.readFileSync(
      path.join(
        root,
        "supabase/migrations/202612220007_activities_realtime_assistant_plan_quotas_sidebar.sql"
      ),
      "utf8"
    );

    expect(activitiesPage).toContain("flowik:activities-changed");
    expect(notifHook).toContain("flowik:activities-changed");
    expect(migration).toContain("ALTER PUBLICATION supabase_realtime ADD TABLE public.activities");
    expect(migration).toContain("sidebar_order");
    expect(migration).toContain("resolve_assistant_plan_quota");
  });
});
