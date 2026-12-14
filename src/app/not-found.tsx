import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/landing/Navbar";
import { FooterSection } from "@/components/landing/FooterSection";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7] flex flex-col justify-between chemicly-spotlight relative overflow-hidden">
      <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
      <div className="absolute inset-x-0 top-16 h-[380px] chemicly-dot-halo pointer-events-none" />

      <Navbar />
      <main className="relative flex-1 flex flex-col items-center justify-center px-4 pt-36 pb-28 text-center">
        <p className="text-6xl sm:text-8xl font-bold tracking-tighter text-white select-none">
          4<span className="text-zinc-700">0</span>4
        </p>
        <h1 className="mt-4 text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Sorry, we couldn&apos;t find the page you&apos;re looking for.
        </p>
        <Link
          href="/"
          className="mt-7 inline-flex items-center gap-2 rounded-lg bg-white hover:bg-zinc-200 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#09090B] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home Page</span>
        </Link>
      </main>
      <FooterSection showCta={false} />
    </div>
  );
}
