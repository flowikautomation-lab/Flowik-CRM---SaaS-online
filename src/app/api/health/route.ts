import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = Date.now();
  let dbStatus: "ok" | "degraded" | "unconfigured" = "unconfigured";

  const admin = createSupabaseAdminClient();
  if (admin) {
    const { error } = await admin.from("plans").select("id").limit(1);
    dbStatus = error ? "degraded" : "ok";
  }

  const status = dbStatus === "ok" ? "operational" : dbStatus === "degraded" ? "degraded" : "limited";

  return NextResponse.json(
    {
      service: "flowik-crm",
      status,
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - startedAt,
      subsystems: {
        database: dbStatus,
        billing: process.env.STRIPE_SECRET_KEY ? "configured" : "unconfigured",
        rateLimit: process.env.UPSTASH_REDIS_REST_URL ? "upstash_redis" : "memory_fallback",
        botProtection: process.env.TURNSTILE_SECRET_KEY ? "turnstile_active" : "dev_optional",
      },
    },
    { status: dbStatus === "degraded" ? 503 : 200 }
  );
}
