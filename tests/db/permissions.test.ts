import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addTeam, as, bootDb, count, one, rejects, rows, USERS } from "./harness";

let db: PGlite;
beforeAll(async () => {
  db = await bootDb();
  await addTeam(db);
});

describe("first-run setup", () => {
  it("only the very first user can claim Founder", async () => {
    await as(db, "outsider");
    expect((await one<{ c: boolean }>(db, "select claim_founder('Hacker') c")).c).toBe(false);
  });
  it("someone who isn't on the team sees nothing", async () => {
    await as(db, "outsider");
    expect(await count(db, "select 1 from clients")).toBe(0);
    expect(await count(db, "select 1 from members")).toBe(0);
    expect(await rejects(db, "insert into tasks (title) values ('x')")).toBe(true);
  });
});

describe("money is private to finance roles", () => {
  it.each(["founder", "admin", "accountant"] as const)("%s sees payments, payroll and salaries", async (who) => {
    await as(db, who);
    expect(await count(db, "select 1 from payments")).toBeGreaterThan(0);
    expect(await count(db, "select 1 from member_compensation")).toBe(2);
  });
  it.each(["manager", "member"] as const)("%s sees no payments or salaries", async (who) => {
    await as(db, who);
    expect(await count(db, "select 1 from payments")).toBe(0);
    expect(await count(db, "select 1 from member_compensation")).toBe(0);
    expect(await count(db, "select 1 from payroll")).toBe(0);
  });
  it("managers can read invoices but not create them", async () => {
    await as(db, "manager");
    expect(await count(db, "select 1 from invoice_summary")).toBeGreaterThan(0);
    expect(await rejects(db, "select next_invoice_number()")).toBe(true);
  });
  it("team members can't see invoices at all", async () => {
    await as(db, "member");
    expect(await count(db, "select 1 from invoice_summary")).toBe(0);
  });
});

describe("expense claims", () => {
  it("a member can submit a claim, only as pending, and sees only their own", async () => {
    await as(db, "member");
    await db.query(`insert into expenses (category, description, amount) values ('Travel', 'Cab to client', 450)`);
    expect(await rejects(db, `insert into expenses (category, description, amount, status) values ('Travel', 'sneaky', 1, 'approved')`)).toBe(true);
    expect(await count(db, "select 1 from expenses")).toBe(1);
  });
  it("an accountant approves it; the member can no longer edit it", async () => {
    await as(db, "accountant");
    expect((await rows(db, "update expenses set status = 'approved' where description = 'Cab to client' returning id")).length).toBe(1);
    await as(db, "member");
    expect((await rows(db, "update expenses set amount = 1 where description = 'Cab to client' returning id")).length).toBe(0);
  });
});

describe("team management", () => {
  it("an admin can't demote or remove a founder", async () => {
    await as(db, "admin");
    expect((await rows(db, `update members set role = 'member' where id = '${USERS.founder}' returning id`)).length).toBe(0);
    expect((await rows(db, `delete from members where id = '${USERS.founder}' returning id`)).length).toBe(0);
  });
  it("an admin can edit a manager", async () => {
    await as(db, "admin");
    expect((await rows(db, `update members set designation = 'PM' where id = '${USERS.manager}' returning id`)).length).toBe(1);
  });
  it("managers and accountants can't add people", async () => {
    for (const who of ["manager", "accountant"] as const) {
      await as(db, who);
      expect(await rejects(db, `insert into members (id, full_name, email) values ('${USERS.outsider}', 'x', 'x@x')`)).toBe(true);
    }
  });
  it("only owners can change company settings", async () => {
    await as(db, "manager");
    expect((await rows(db, "update company_settings set name = 'x' returning id")).length).toBe(0);
    await as(db, "admin");
    expect((await rows(db, "update company_settings set tagline = 'ok' returning id")).length).toBe(1);
  });
});

describe("tasks & time", () => {
  it("assignee can complete a task (completed_at set); can't delete someone else's", async () => {
    await as(db, "manager");
    await db.query(`insert into tasks (title, assignee_id) values ('Build header', '${USERS.member}')`);
    await as(db, "member");
    const [t] = await rows<{ completed_at: string | null }>(db, "update tasks set status = 'done' where title = 'Build header' returning completed_at");
    expect(t.completed_at).not.toBeNull();
    expect((await rows(db, "delete from tasks where title = 'Build header' returning id")).length).toBe(0);
  });
  it("members log only their own time", async () => {
    await as(db, "member");
    await db.query(`insert into time_entries (minutes, note) values (90, 'dev')`);
    expect(await rejects(db, `insert into time_entries (member_id, minutes) values ('${USERS.manager}', 30)`)).toBe(true);
  });
  it("managers see everyone's time", async () => {
    await as(db, "manager");
    expect(await count(db, "select 1 from time_entries")).toBeGreaterThan(0);
  });
});

describe("audit log", () => {
  it("is append-only", async () => {
    await as(db, "founder");
    await db.query(`insert into activity_log (entity_type, action, summary) values ('client', 'created', 'x')`);
    expect(await rejects(db, "delete from activity_log")).toBe(true);
    expect(await rejects(db, "update activity_log set summary = 'changed'")).toBe(true);
  });
  it("members see only their own entries", async () => {
    await as(db, "member");
    expect(await count(db, `select 1 from activity_log where actor_id <> '${USERS.member}'`)).toBe(0);
  });
});
