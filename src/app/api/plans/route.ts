import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_CONFIGURABLE_PLANS,
  PLAN_ORDER,
  hydratePlanWithOfficialPricing,
  isValidPlanSlug,
} from "@/lib/billing/plan-catalog";
import type { Plan } from "@/types/saas";

const PLANS_CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
};

export async function GET() {
  try {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { plans: DEFAULT_CONFIGURABLE_PLANS, source: "fallback" },
        { headers: PLANS_CACHE_HEADERS }
      );
    }

    const { data, error } = await admin
      .from("plans")
      .select(
        "id, name, slug, description, stripe_product_id, stripe_price_id, currency, monthly_price, limits, features, is_active, is_recommended"
      )
      .eq("is_active", true);

    if (error || !data || data.length === 0) {
      return NextResponse.json(
        { plans: DEFAULT_CONFIGURABLE_PLANS, source: "fallback" },
        { headers: PLANS_CACHE_HEADERS }
      );
    }

    const hydrated = (data as Plan[])
      .map(hydratePlanWithOfficialPricing)
      .sort((a, b) => {
        const orderA = isValidPlanSlug(a.slug) ? PLAN_ORDER[a.slug] : 99;
        const orderB = isValidPlanSlug(b.slug) ? PLAN_ORDER[b.slug] : 99;
        return orderA - orderB;
      });

    return NextResponse.json(
      { plans: hydrated, source: "supabase" },
      { headers: PLANS_CACHE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { plans: DEFAULT_CONFIGURABLE_PLANS, source: "fallback" },
      { headers: PLANS_CACHE_HEADERS }
    );
  }
}
