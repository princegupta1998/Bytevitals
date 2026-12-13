import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addTeam, as, asSuperuser, bootDb, one, rejects, rows, USERS } from "./harness";

let db: PGlite;
beforeAll(async () => {
  db = await bootDb();
  await addTeam(db);
});

const range = "(current_date - 365)::date, current_date";

describe("finance_summary matches raw sums", () => {
  it("revenue, expenses, months and breakdowns all add up", async () => {
    await as(db, "founder");
    const { s } = await one<{ s: { revenue: number; expenses: number; monthly: { revenue: number }[]; by_source: Record<string, number>; by_category: Record<string, number> } }>(
      db,
      `select finance_summary(${range}) s`,
    );
    await asSuperuser(db);
    const raw = await one<{ r: number; e: number }>(
      db,
      `select (select coalesce(sum(amount),0) from payments where received_on between current_date - 365 and current_date) r,
              (select coalesce(sum(amount),0) from expenses where status in ('approved','reimbursed') and spent_on between current_date - 365 and current_date) e`,
    );
    expect(Number(s.revenue)).toBeCloseTo(Number(raw.r), 2);
    expect(Number(s.expenses)).toBeCloseTo(Number(raw.e), 2);
    expect(s.monthly.reduce((a, m) => a + Number(m.revenue), 0)).toBeCloseTo(Number(s.revenue), 2);
    expect(Object.values(s.by_source).reduce((a, v) => a + Number(v), 0)).toBeCloseTo(Number(s.revenue), 2);
    expect(Object.values(s.by_category).reduce((a, v) => a + Number(v), 0)).toBeCloseTo(Number(s.expenses), 2);
  });
  it("is not capped at 1,000 rows (the bug it replaces)", async () => {
    await asSuperuser(db);
    await db.exec(`insert into payments (source, amount, received_on, method) select 'other', 1, current_date, 'cash' from generate_series(1, 1500)`);
    await as(db, "founder");
    const { s } = await one<{ s: { by_source: Record<string, number> } }>(db, `select finance_summary(current_date, current_date) s`);
    expect(Number(s.by_source.other)).toBeGreaterThanOrEqual(1500);
  });
  it("team members get zeros (RLS still applies)", async () => {
    await as(db, "member");
    const { s } = await one<{ s: { revenue: number } }>(db, `select finance_summary(${range}) s`);
    expect(Number(s.revenue)).toBe(0);
  });
});

describe("invoice & client numbers", () => {
  it("aging buckets add up to the outstanding total", async () => {
    await as(db, "accountant");
    const { s } = await one<{ s: { outstanding: number; aging: { amount: number }[] } }>(db, "select invoice_stats() s");
    expect(s.aging.reduce((a, b) => a + Number(b.amount), 0)).toBeCloseTo(Number(s.outstanding), 2);
  });
  it("client_stats outstanding equals the invoice total", async () => {
    await as(db, "accountant");
    const { s } = await one<{ s: { outstanding: number } }>(db, "select invoice_stats() s");
    const { t } = await one<{ t: number }>(db, "select coalesce(sum(outstanding),0) t from client_stats()");
    expect(Number(t)).toBeCloseTo(Number(s.outstanding), 2);
  });
});

describe("save_invoice is atomic", () => {
  const header = (clientId: string, extra: Record<string, unknown> = {}) =>
    JSON.stringify({ client_id: clientId, project_id: "", issue_date: "2026-12-01", due_date: "2026-12-16", status: "draft", subtotal: 1500, discount: 0, tax_rate: 18, tax_amount: 270, total: 1770, notes: null, terms: null, ...extra });
  const items = JSON.stringify([
    { service_id: null, description: "Design", quantity: 1, unit_price: 1000, amount: 1000 },
    { service_id: null, description: "Dev", quantity: 2, unit_price: 250, amount: 500 },
  ]);
  let clientId = "";
  let invoiceId = "";

  it("creates the invoice, its number and its lines together", async () => {
    await as(db, "accountant");
    clientId = (await one<{ id: string }>(db, "select id from clients limit 1")).id;
    invoiceId = (await one<{ id: string }>(db, "select save_invoice(null, $1::jsonb, $2::jsonb) id", [header(clientId), items])).id;
    expect((await one<{ number: string }>(db, "select number from invoices where id = $1", [invoiceId])).number).toMatch(/^BV-\d+$/);
    expect((await rows(db, "select 1 from invoice_items where invoice_id = $1", [invoiceId])).length).toBe(2);
  });
  it("a bad line rolls back the whole edit (old lines kept)", async () => {
    await as(db, "accountant");
    const bad = JSON.stringify([{ description: "x", quantity: -1, unit_price: 5, amount: -5 }]);
    expect(await rejects(db, "select save_invoice($1, $2::jsonb, $3::jsonb)", [invoiceId, header(clientId), bad])).toBe(true);
    expect((await rows(db, "select 1 from invoice_items where invoice_id = $1", [invoiceId])).length).toBe(2);
  });
  it("void invoices can't be edited", async () => {
    await as(db, "accountant");
    await db.query("update invoices set status = 'void' where id = $1", [invoiceId]);
    expect(await rejects(db, "select save_invoice($1, $2::jsonb, $3::jsonb)", [invoiceId, header(clientId), items])).toBe(true);
  });
  it("managers and members can't save invoices", async () => {
    for (const who of ["manager", "member"] as const) {
      await as(db, who);
      expect(await rejects(db, "select save_invoice(null, $1::jsonb, $2::jsonb)", [header(clientId), items])).toBe(true);
    }
  });
});

describe("pay_payroll is atomic and idempotent", () => {
  it("books exactly one salary expense even if clicked twice", async () => {
    await as(db, "accountant");
    await db.query(`insert into payroll (member_id, period, base, bonus, deductions) values ('${USERS.member}', date_trunc('month', current_date)::date, 40000, 5000, 2000)`);
    const { id } = await one<{ id: string }>(db, "select id from payroll limit 1");
    const a = (await one<{ e: string }>(db, "select pay_payroll($1) e", [id])).e;
    const b = (await one<{ e: string }>(db, "select pay_payroll($1) e", [id])).e;
    expect(a).toBe(b);
    expect(Number((await one<{ amount: number }>(db, "select amount from expenses where id = $1", [a])).amount)).toBe(43000);
    expect((await one<{ status: string }>(db, "select status from payroll where id = $1", [id])).status).toBe("paid");
  });
});

describe("project_stats & time_summary", () => {
  it("hours, billable hours and labour cost per project", async () => {
    await as(db, "manager");
    const { id } = await one<{ id: string }>(db, "select id from projects where status = 'active' limit 1");
    await db.query(`insert into time_entries (member_id, project_id, minutes, billable) values ($1, $2, 120, true), ($1, $2, 60, false)`, [USERS.member, id]);
    await as(db, "founder");
    const s = await one<{ minutes: number; billable_minutes: number; labour_cost: number }>(db, "select * from project_stats($1)", [id]);
    expect(Number(s.minutes)).toBe(180);
    expect(Number(s.billable_minutes)).toBe(120);
    expect(Number(s.labour_cost)).toBeCloseTo(3 * 227, 2);
  });
  it("managers see hours but labour cost stays hidden (no salary access)", async () => {
    await as(db, "manager");
    const { l } = await one<{ l: number }>(db, "select coalesce(sum(labour_cost),0) l from project_stats()");
    expect(Number(l)).toBe(0);
  });
  it("time_summary groups by member", async () => {
    await as(db, "founder");
    const { s } = await one<{ s: { by_member: Record<string, { minutes: number }> } }>(db, "select time_summary(current_date - 1, current_date) s");
    expect(s.by_member[USERS.member].minutes).toBeGreaterThanOrEqual(180);
  });
});

describe("leads remember when they closed", () => {
  it("won sets closed_at, editing keeps it, reopening clears it", async () => {
    await as(db, "manager");
    const { id } = await one<{ id: string }>(db, "insert into leads (title) values ('Deal') returning id");
    const won = (await one<{ c: string }>(db, "update leads set stage = 'won' where id = $1 returning closed_at c", [id])).c;
    expect(won).not.toBeNull();
    expect(String((await one<{ c: string }>(db, "update leads set notes = 'x' where id = $1 returning closed_at c", [id])).c)).toBe(String(won));
    expect((await one<{ c: string | null }>(db, "update leads set stage = 'proposal' where id = $1 returning closed_at c", [id])).c).toBeNull();
  });
});

describe("sidebar badges", () => {
  it("finance counts are hidden from team members", async () => {
    await as(db, "member");
    const { s } = await one<{ s: { pending_expenses: number; overdue_invoices: number } }>(db, "select sidebar_counts() s");
    expect(s.pending_expenses).toBe(0);
    expect(s.overdue_invoices).toBe(0);
  });
});
