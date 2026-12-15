import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function readRepoFile(relativePath: string): string {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf-8");
}

describe("Mobile & Tablet Responsive Guards", () => {
  it("uses overflow-x: clip on html and body in globals.css so sticky elements work without horizontal scroll", () => {
    const css = readRepoFile("src/app/globals.css");
    expect(css).toContain("overflow-x: clip;");
  });

  it("provides mobile drawer toggle, Escape close, and tablet CTA in Navbar", () => {
    const navbar = readRepoFile("src/components/landing/Navbar.tsx");
    expect(navbar).toContain("Toggle navigation menu");
    expect(navbar).toContain('e.key === "Escape"');
    expect(navbar).toContain("flex lg:hidden");
    expect(navbar).toContain("hidden sm:inline-flex");
    expect(navbar).toContain("min-h-[44px]");
  });

  it("wraps wide tables in overflow-x-auto containers in PricingSection and FeaturesPageView", () => {
    const pricing = readRepoFile("src/components/landing/PricingSection.tsx");
    const features = readRepoFile("src/components/landing/FeaturesPageView.tsx");
    expect(pricing).toContain('className="overflow-x-auto"');
    expect(pricing).toContain("sticky left-0 z-10");
    expect(pricing).toContain("md:grid-cols-2 lg:grid-cols-3");
    expect(features).toContain("overflow-x-auto");
    expect(features).toContain("min-w-[460px]");
  });

  it("stacks the AI CRM speed selector cleanly on mobile and centers tablet bento/testimonials grids", () => {
    const aiView = readRepoFile("src/components/landing/AiCrmPageView.tsx");
    const bento = readRepoFile("src/components/landing/ChemiclyBentoSection.tsx");
    const testimonials = readRepoFile("src/components/landing/TestimonialsSection.tsx");

    expect(aiView).toContain("grid-cols-1 sm:grid-cols-3");
    expect(bento).toContain("grid-cols-1 md:grid-cols-2 lg:grid-cols-12");
    expect(testimonials).toContain("grid-cols-1 md:grid-cols-2 lg:grid-cols-3");
  });
});
