import "server-only";
import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { can, type Capability } from "@/lib/permissions";
import type { Member } from "@/lib/types";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(env.supabaseUrl(), env.supabaseAnonKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component — middleware refreshes the session instead.
        }
      },
    },
  });
}

/** Service-role client for admin-only auth operations (creating logins). Never sent to the browser. */
export function createAdminClient() {
  const key = env.supabaseServiceRoleKey();
  if (!key) return null;
  return createSupabaseClient(env.supabaseUrl(), key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export type SessionUser = { id: string; email: string | null };

/**
 * Signed-in, active team member — cached once per request so layouts,
 * pages and actions can all call it cheaply.
 *
 * getClaims() verifies the JWT locally when the project uses asymmetric
 * signing keys (no round trip to Supabase Auth); otherwise it falls back
 * to a server check. Either way the identity is verified, never trusted
 * blindly from the cookie.
 */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const user: SessionUser | null = claims?.sub ? { id: claims.sub, email: (claims.email as string | undefined) ?? null } : null;
  if (!user) return { supabase, user: null, member: null as Member | null };
  const { data: member } = await supabase.from("members").select("*").eq("id", user.id).maybeSingle<Member>();
  return { supabase, user, member: member && member.status === "active" ? member : null };
});

/** For pages: redirects to /login, /setup or /no-access as needed. */
export async function requireMember(capability?: Capability) {
  const { supabase, user, member } = await getSession();
  if (!user) redirect("/login");
  if (!member) redirect("/setup");
  if (capability && !can(member.role, capability)) redirect("/no-access");
  return { supabase, user, member };
}

/** For server actions: throws instead of redirecting. */
export async function memberForAction(capability?: Capability) {
  const { supabase, user, member } = await getSession();
  if (!user || !member) throw new Error("You are not signed in as an active team member");
  if (capability && !can(member.role, capability)) throw new Error("You don't have permission to do that");
  return { supabase, user, member };
}
