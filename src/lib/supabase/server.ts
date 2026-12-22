import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { readServerEnv } from "@/lib/env";

export async function createSupabaseServerClient() {
  const url =
    readServerEnv("NEXT_PUBLIC_SUPABASE_URL") ||
    readServerEnv("SUPABASE_URL") ||
    process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    readServerEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") ||
    readServerEnv("SUPABASE_ANON_KEY") ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component where setting cookies is ignored
        }
      },
    },
  });
}
