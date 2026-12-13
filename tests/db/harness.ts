import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const SUPA = join(__dirname, "..", "..", "supabase");
export const sql = (file: string) => readFileSync(join(SUPA, file), "utf8").replace("create extension if not exists pgcrypto;", "");

export const USERS = {
  founder: "11111111-1111-1111-1111-111111111111",
  admin: "22222222-2222-2222-2222-222222222222",
  manager: "33333333-3333-3333-3333-333333333333",
  accountant: "44444444-4444-4444-4444-444444444444",
  member: "55555555-5555-5555-5555-555555555555",
  outsider: "66666666-6666-6666-6666-666666666666",
} as const;
export type Who = keyof typeof USERS;

/** A Postgres with Supabase's auth bits stubbed: auth.users, auth.uid(), anon/authenticated roles. */
export async function bootDb({ seed = true } = {}) {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
    insert into auth.users (id, email) values ${Object.entries(USERS).map(([k, id]) => `('${id}', '${k}@bytevitals.test')`).join(",")};
  `);
  await db.exec(sql("schema.sql"));
  if (seed) await db.exec(sql("seed.sql"));
  return db;
}

/** Creates the team: the first user claims Founder, then the founder adds everyone else. */
export async function addTeam(db: PGlite) {
  await as(db, "founder");
  await db.query(`select claim_founder('Founder')`);
  await db.exec(`
    insert into members (id, full_name, email, role) values
      ('${USERS.admin}', 'Admin', 'admin@bytevitals.test', 'admin'),
      ('${USERS.manager}', 'Manager', 'manager@bytevitals.test', 'manager'),
      ('${USERS.accountant}', 'Accountant', 'accountant@bytevitals.test', 'accountant'),
      ('${USERS.member}', 'Member', 'member@bytevitals.test', 'member');
    insert into member_compensation (member_id, monthly_salary, hourly_cost) values
      ('${USERS.member}', 40000, 227), ('${USERS.manager}', 60000, 340);
  `);
}

/** Switch to a signed-in user (RLS applies as for the real API). */
export async function as(db: PGlite, who: Who) {
  await db.exec(`set role authenticated; select set_config('test.uid', '${USERS[who]}', false);`);
}
export async function asSuperuser(db: PGlite) {
  await db.exec(`reset role;`);
}

export async function rows<T = Record<string, unknown>>(db: PGlite, q: string, params: unknown[] = []) {
  return (await db.query<T>(q, params)).rows;
}
export async function one<T = Record<string, unknown>>(db: PGlite, q: string, params: unknown[] = []) {
  return (await rows<T>(db, q, params))[0];
}
export async function count(db: PGlite, q: string, params: unknown[] = []) {
  return Number((await one<{ c: number }>(db, `select count(*)::int as c from (${q}) x`, params)).c);
}
/** Resolves true if the statement is rejected (RLS / privilege / check / exception). */
export async function rejects(db: PGlite, q: string, params: unknown[] = []) {
  try {
    await db.query(q, params);
    return false;
  } catch {
    return true;
  }
}
