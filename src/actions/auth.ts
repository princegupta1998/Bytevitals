"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function signIn(_prev: { error?: string } | undefined, fd: FormData): Promise<{ error?: string }> {
  const email = String(fd.get("email") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  const next = String(fd.get("next") ?? "/dashboard");
  if (!email || !password) return { error: "Email and password are required" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: error.message };

  // Only allow internal redirects.
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/** First run only: the first signed-in user becomes Founder and names the company. */
export async function setupCompany(_prev: { error?: string } | undefined, fd: FormData): Promise<{ error?: string }> {
  const parsed = z
    .object({ full_name: z.string().trim().min(1, "Your name is required").max(200), company: z.string().trim().min(1, "Company name is required").max(200) })
    .safeParse({ full_name: fd.get("full_name"), company: fd.get("company") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const { data: claimed, error } = await supabase.rpc("claim_founder", { p_full_name: parsed.data.full_name });
  if (error) return { error: error.message };
  if (!claimed) return { error: "This company has already been set up. Ask a founder to add you from the Team page." };

  await supabase.from("company_settings").update({ name: parsed.data.company }).eq("id", 1);
  await supabase.from("activity_log").insert({ entity_type: "settings", action: "created", summary: `Set up ${parsed.data.company}` });
  redirect("/dashboard");
}
