import { createClient } from "@supabase/supabase-js";
import { readServerEnv } from "@/lib/env";

/**
 * Privileged service-role client. NEVER import this in Client Components.
 */
export function createSupabaseAdminClient() {
  const url =
    readServerEnv("NEXT_PUBLIC_SUPABASE_URL") ||
    readServerEnv("SUPABASE_URL") ||
    process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = readServerEnv("SUPABASE_SERVICE_ROLE_KEY");

  if (!url || !serviceRoleKey) {
    return null;
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
