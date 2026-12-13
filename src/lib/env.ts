function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable: ${name}. See .env.example`);
  return value;
}

// Read lazily so `next build` works without secrets present.
export const env = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  /** Prefers the new publishable key (set by the Vercel–Supabase integration); falls back to the legacy anon key. */
  supabaseAnonKey: () =>
    required(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ),
  /** Server-only admin key for creating team logins. Prefers the new secret key; falls back to legacy service_role. */
  supabaseServiceRoleKey: () => process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || null,
  credentialsKey: () => required("CREDENTIALS_ENCRYPTION_KEY", process.env.CREDENTIALS_ENCRYPTION_KEY),
  timeZone: () => process.env.APP_TIMEZONE || "Asia/Kolkata",
};
