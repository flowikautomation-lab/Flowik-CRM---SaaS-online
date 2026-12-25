import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbHealthy = false;

  const admin = createSupabaseAdminClient();
  if (admin) {
    const { error } = await admin.from("plans").select("id").limit(1);
    dbHealthy = !error;
  }

  return NextResponse.json(
    {
      service: "flowik-crm",
      status: dbHealthy ? "operational" : "degraded",
      timestamp: new Date().toISOString(),
    },
    {
      status: dbHealthy ? 200 : 503,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        "X-Content-Type-Options": "nosniff",
      },
    }
  );
}
