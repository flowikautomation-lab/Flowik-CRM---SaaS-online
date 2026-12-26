import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { resolvePostAuthRoute } from "@/lib/auth/post-auth";

const postLoginBodySchema = z.object({
  redirect: z.string().max(512).nullable().optional(),
  plan: z.string().max(64).nullable().optional(),
  billing: z.enum(["monthly", "annual", "biennial"]).nullable().optional(),
  mode: z.enum(["trial", "direct"]).nullable().optional(),
});

export async function POST(req: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  if (!supabase || !admin) {
    return NextResponse.json(
      { error: "Supabase configuration missing" },
      { status: 503, headers }
    );
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  }

  const rawBody = await req.json().catch(() => ({}));
  const parsed = postLoginBodySchema.safeParse(rawBody);
  const redirectParam = parsed.success ? parsed.data.redirect : null;
  const planParam = parsed.success ? parsed.data.plan : null;
  const billingParam = parsed.success ? parsed.data.billing : null;
  const modeParam = parsed.success ? parsed.data.mode : null;

  const resolution = await resolvePostAuthRoute({
    supabase,
    admin,
    user,
    redirectParam,
    planParam,
    billingParam,
    modeParam,
  });

  const res = NextResponse.json({ ok: true, ...resolution }, { headers });
  res.cookies.set("flowik_returning_user", "1", {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    secure: req.nextUrl.protocol === "https:",
    maxAge: 60 * 60 * 24 * 180,
  });
  return res;
}
