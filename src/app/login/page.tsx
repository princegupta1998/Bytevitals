import type { Metadata } from "next";
import { BrandMark } from "@/components/brand-mark";
import { BRAND } from "@/lib/brand";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const company = process.env.NEXT_PUBLIC_COMPANY_NAME || BRAND.name;
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <BrandMark name={company} size="lg" className="mx-auto mb-3" />
          <h1 className="text-xl font-semibold tracking-tight text-white">Sign in to {company}</h1>
          <p className="mt-1 text-sm text-zinc-400">{BRAND.tagline}</p>
        </div>
        <div className="rounded-xl bg-white p-6 shadow-xl">
          <LoginForm next={next ?? "/dashboard"} />
        </div>
      </div>
    </main>
  );
}
