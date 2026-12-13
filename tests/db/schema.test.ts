import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { bootDb, rows, sql } from "./harness";

const verify = () => sql("verify-install.sql");
const failing = async (db: PGlite) => (await rows<{ status: string; check_name: string }>(db, verify())).filter((r) => r.status === "❌").map((r) => r.check_name);

describe("install paths", () => {
  it("fresh install + demo data passes every install check", async () => {
    const db = await bootDb();
    expect(await failing(db)).toEqual([]);
  });

  it("schema.sql is safe to run twice", async () => {
    const db = await bootDb({ seed: false });
    await db.exec(sql("schema.sql"));
    expect(await failing(db)).toEqual([]);
  });

  it("migration 002 is safe to run twice", async () => {
    const db = await bootDb({ seed: false });
    await db.exec(sql("migrations/002_performance_and_integrity.sql"));
    await db.exec(sql("migrations/002_performance_and_integrity.sql"));
    expect(await failing(db)).toEqual([]);
  });

  it("upgrading an old WorkLog database with reset-from-worklog.sql works and keeps logins", async () => {
    const db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users (id uuid primary key, email text);
      create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
      insert into auth.users values (gen_random_uuid(), 'old@worklog.test');`);
    // Minimal stand-in for the old WorkLog tables that clash with ByteVitals.
    await db.exec(`
      create type task_status as enum ('todo','done');
      create table public.websites (id uuid primary key default gen_random_uuid(), name text);
      create table public.tasks (id uuid primary key default gen_random_uuid(), website_id uuid references public.websites(id), title text, status task_status);
      create table public.activity_log (id bigint generated always as identity primary key, summary text);
      insert into public.websites (name) values ('old');`);
    await db.exec(sql("reset-from-worklog.sql"));
    expect(await failing(db)).toEqual([]);
    expect((await rows(db, "select count(*)::int c from auth.users"))[0]).toEqual({ c: 1 });
  });
});

describe("demo data sanity", () => {
  it("seed invoices use the BV- prefix and totals include 18% GST", async () => {
    const db = await bootDb();
    const bad = await rows(db, `select number from invoices where number not like 'BV-%' or abs(total - round(subtotal * 1.18, 2)) > 0.01`);
    expect(bad).toEqual([]);
  });
  it("seed.sql contains no leftover placeholder company names", () => {
    const seed = readFileSync(join(__dirname, "..", "..", "supabase", "seed.sql"), "utf8");
    expect(seed).not.toMatch(/pixel|pine studio|worklog/i);
  });
});
