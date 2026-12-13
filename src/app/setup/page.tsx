import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOut } from "@/actions/auth";
import { BrandMark } from "@/components/brand-mark";
import { BRAND } from "@/lib/brand";
import { getSession } from "@/lib/supabase/server";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Set up" };
export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const { supabase, user, member } = await getSession();
  if (!user) redirect("/login");
  if (member) redirect("/dashboard");

  const { data: hasMembers } = await supabase.rpc("company_has_members");

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <BrandMark name={BRAND.name} size="lg" className="mx-auto mb-3" />
          <h1 className="text-xl font-semibold tracking-tight text-white">{hasMembers ? "You're not on the team yet" : `Set up ${BRAND.name}`}</h1>
          <p className="mt-1 text-sm text-zinc-400">
            {hasMembers
              ? `You're signed in as ${user.email}, but this account hasn't been added to the team (or has been deactivated).`
              : "You're the first person here, so you'll become the Founder with full access."}
          </p>
        </div>
        <div className="rounded-xl bg-white p-6 shadow-xl">
          {hasMembers ? (
            <div className="space-y-4 text-sm text-zinc-600">
              <p>Ask a founder or admin to add <strong className="text-zinc-900">{user.email}</strong> from the Team page.</p>
              <form action={signOut}>
                <button className="h-9 w-full rounded-md border border-zinc-300 text-sm font-medium hover:bg-zinc-50">Sign out</button>
              </form>
            </div>
          ) : (
            <SetupForm defaultName={user.email?.split("@")[0] ?? ""} />
          )}
        </div>
      </div>
    </main>
  );
}
