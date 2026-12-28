"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Loader2, CheckCircle2 } from "lucide-react";
import { FlowikLogo } from "@/components/brand/FlowikLogo";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setErrorMsg("Supabase not configured.");
      setLoading(false);
      return;
    }

    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
      return;
    }
    setDone(true);
    setLoading(false);
    setTimeout(() => router.push("/login"), 1800);
  };

  return (
    <div className="relative min-h-screen bg-[#060609] text-[#F5F5F7] flex flex-col items-center justify-center p-4 overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 chemicly-starfield opacity-80" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 chemicly-spotlight opacity-55" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[720px] h-[360px] blur-3xl opacity-65"
        style={{
          background:
            "radial-gradient(ellipse 60% 55% at 50% 0%, rgba(124,58,237,0.32), rgba(37,99,235,0.12) 48%, transparent 76%)",
        }}
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/[0.10] bg-[#0B0B11]/85 backdrop-blur-xl p-8 space-y-6 shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
        <FlowikLogo href="/" />
        <div>
          <h1 className="text-2xl font-semibold text-white">Update Password</h1>
          <p className="mt-1 text-sm text-white/60">
            Choose a new password for your FLOWIK CRM account.
          </p>
        </div>

        {done ? (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 flex items-center gap-3 text-sm text-emerald-200">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>Password updated. Redirecting to login...</span>
          </div>
        ) : (
          <form onSubmit={handleUpdate} className="space-y-4">
            {errorMsg && (
              <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl p-3">
                {errorMsg}
              </p>
            )}
            <div className="relative">
              <Lock className="w-4 h-4 text-white/35 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="New password (min 6 characters)"
                className="w-full rounded-xl border border-white/12 bg-[#080A10] pl-10 pr-4 py-3 text-sm text-white focus:border-[#246BFF] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#246BFF] hover:bg-[#1d5be0] py-3 text-sm font-semibold text-white cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Save New Password</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
