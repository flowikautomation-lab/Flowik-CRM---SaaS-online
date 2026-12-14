import React, { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/AuthCard";

export const metadata: Metadata = {
  title: "Login",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#060609]" />}>
      <AuthCard mode="login" />
    </Suspense>
  );
}
