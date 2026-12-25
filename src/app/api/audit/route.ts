import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

function toCsvCell(val: unknown): string {
  const s = typeof val === "string" ? val : JSON.stringify(val ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  const format = req.nextUrl.searchParams.get("format") === "csv" ? "csv" : "json";
  const resource = format === "csv" ? "api:reports:export" : "api:audit:read";

  const authz = await authorizeWorkspaceRequest(req, resource);
  if (!authz.ok) {
    return authz.response;
  }

  const rl = await checkRateLimit("api", `audit:${authz.ctx.userId}`, { limit: 30, windowSeconds: 60 });
  if (!rl.allowed) {
    return buildRateLimitResponse(rl);
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(10, Number(req.nextUrl.searchParams.get("limit") || 50)));
  const offset = (page - 1) * limit;

  const { data, error, count } = await admin
    .from("security_events")
    .select("id, request_id, actor_user_id, actor_type, event_type, resource, severity, metadata, created_at", {
      count: "exact",
    })
    .eq("organization_id", authz.ctx.organizationId)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (format === "csv") {
    const rows = data || [];
    const header = ["id", "created_at", "severity", "actor_type", "actor_user_id", "event_type", "resource", "request_id", "metadata"];
    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          toCsvCell(r.id),
          toCsvCell(r.created_at),
          toCsvCell(r.severity),
          toCsvCell(r.actor_type),
          toCsvCell(r.actor_user_id),
          toCsvCell(r.event_type),
          toCsvCell(r.resource),
          toCsvCell(r.request_id),
          toCsvCell(r.metadata),
        ].join(",")
      ),
    ];

    return new NextResponse(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="flowik-audit-${authz.ctx.organizationId.slice(0, 8)}.csv"`,
        "Cache-Control": "no-store, private",
      },
    });
  }

  return NextResponse.json(
    {
      events: data ?? [],
      page,
      limit,
      total: count ?? 0,
    },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
