-- =====================================================================
-- ByteVitals — RESET + INSTALL for an existing WorkLog Supabase project
--
-- ⚠ DESTRUCTIVE: permanently deletes the old WorkLog data (websites,
--   tasks, time entries, credentials, share log, activity log), then
--   installs the ByteVitals schema. Your login users are NOT touched.
--
-- Supabase → SQL Editor → New query → paste this whole file → Run.
-- =====================================================================

-- ---------- 1. Remove old WorkLog tables, types and functions ----------
drop table if exists
  public.credential_shares,
  public.credentials,
  public.time_entries,
  public.tasks,
  public.websites,
  public.activity_log
  cascade;

drop type if exists public.task_status cascade;
drop type if exists public.task_priority cascade;
drop function if exists public.tasks_completed_at() cascade;

-- ---------- 2. Install ByteVitals ----------

create extension if not exists pgcrypto;

-- =====================================================================
-- 1. Helpers
-- =====================================================================
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- =====================================================================
-- 2. Team members (linked 1:1 to Supabase auth users)
-- =====================================================================
create table if not exists public.members (
  id               uuid primary key references auth.users(id) on delete cascade,
  full_name        text not null check (char_length(full_name) between 1 and 200),
  email            text not null,
  phone            text,
  role             text not null default 'member'
                   check (role in ('founder','co_founder','admin','manager','accountant','member')),
  department       text,          -- Development, Design, SEO, Video, ...
  designation      text,          -- "Senior Shopify Developer"
  employment_type  text not null default 'full_time'
                   check (employment_type in ('full_time','part_time','contract','intern','freelancer')),
  joined_on        date,
  status           text not null default 'active' check (status in ('active','inactive')),
  skills           text[] not null default '{}',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists members_status_idx on public.members(status, role);

-- ---------------------------------------------------------------------
-- Role helpers. SECURITY DEFINER so policies can read `members`
-- without recursing into members' own RLS.
-- ---------------------------------------------------------------------
create or replace function public.current_app_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.members where id = auth.uid() and status = 'active'
$$;

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where id = auth.uid() and status = 'active')
$$;

create or replace function public.has_role(roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = any(roles) from public.members where id = auth.uid() and status = 'active'), false)
$$;

-- Role groups used throughout the policies:
--   OWNERS  = founder, co_founder, admin
--   MANAGE  = OWNERS + manager            (CRM, projects, catalog)
--   FINANCE = OWNERS + accountant         (money, payroll, salaries)
create or replace function public.is_owner()   returns boolean language sql stable as $$ select public.has_role(array['founder','co_founder','admin']) $$;
create or replace function public.can_manage() returns boolean language sql stable as $$ select public.has_role(array['founder','co_founder','admin','manager']) $$;
create or replace function public.can_finance() returns boolean language sql stable as $$ select public.has_role(array['founder','co_founder','admin','accountant']) $$;

-- Private compensation (salary / internal cost rate). Finance-only.
create table if not exists public.member_compensation (
  member_id       uuid primary key references public.members(id) on delete cascade,
  monthly_salary  numeric(14,2) not null default 0 check (monthly_salary >= 0),
  hourly_cost     numeric(12,2) not null default 0 check (hourly_cost >= 0),
  notes           text,
  updated_at      timestamptz not null default now()
);

-- =====================================================================
-- 3. Company settings (single row)
-- =====================================================================
create table if not exists public.company_settings (
  id                       int primary key default 1 check (id = 1),
  name                     text not null default 'ByteVitals',
  legal_name               text,
  tagline                  text,
  email                    text,
  phone                    text,
  website                  text,
  address                  text,
  gstin                    text,
  pan                      text,
  currency                 text not null default 'INR',
  tax_rate                 numeric(5,2) not null default 18 check (tax_rate between 0 and 100),
  invoice_prefix           text not null default 'BV-',
  next_invoice_number      int not null default 1001,
  payment_terms_days       int not null default 15,
  fy_start_month           int not null default 4 check (fy_start_month between 1 and 12),
  monthly_revenue_target   numeric(14,2) not null default 0,
  monthly_expense_budget   numeric(14,2) not null default 0,
  bank_details             text,
  invoice_notes            text,
  updated_at               timestamptz not null default now()
);
insert into public.company_settings (id) values (1) on conflict (id) do nothing;

-- Atomically reserve the next invoice number ("BV-1001").
create or replace function public.next_invoice_number()
returns text language plpgsql security definer set search_path = public as $$
declare
  result text;
begin
  if not public.can_finance() then
    raise exception 'Not allowed';
  end if;
  update public.company_settings
     set next_invoice_number = next_invoice_number + 1
   where id = 1
  returning invoice_prefix || (next_invoice_number - 1)::text into result;
  return result;
end $$;

-- =====================================================================
-- 4. Services & pricing catalog
-- =====================================================================
create table if not exists public.services (
  id             uuid primary key default gen_random_uuid(),
  category       text not null,                       -- Website Development, SEO, ...
  name           text not null check (char_length(name) between 1 and 200),
  description    text,
  billing_type   text not null default 'one_time'
                 check (billing_type in ('one_time','monthly','hourly','per_unit')),
  price          numeric(14,2) not null default 0 check (price >= 0),
  unit           text,                                -- "per image", "per video"
  cost_estimate  numeric(14,2) not null default 0 check (cost_estimate >= 0),
  delivery_days  int check (delivery_days is null or delivery_days >= 0),
  features       text[] not null default '{}',
  is_active      boolean not null default true,
  sort_order     int not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists services_category_idx on public.services(category, sort_order);

-- =====================================================================
-- 5. Clients & leads (CRM)
-- =====================================================================
create table if not exists public.clients (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (char_length(name) between 1 and 200),
  contact_name        text,
  email               text,
  phone               text,
  website             text,
  industry            text,
  city                text,
  country             text default 'India',
  address             text,
  gstin               text,
  source              text,
  status              text not null default 'active'
                      check (status in ('onboarding','active','paused','churned')),
  account_manager_id  uuid references public.members(id) on delete set null,
  tags                text[] not null default '{}',
  notes               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists clients_name_idx on public.clients(name);

create table if not exists public.leads (
  id               uuid primary key default gen_random_uuid(),
  title            text not null check (char_length(title) between 1 and 300),
  contact_name     text,
  company          text,
  email            text,
  phone            text,
  source           text,
  service_id       uuid references public.services(id) on delete set null,
  estimated_value  numeric(14,2) not null default 0 check (estimated_value >= 0),
  stage            text not null default 'new'
                   check (stage in ('new','contacted','qualified','proposal','negotiation','won','lost')),
  probability      int not null default 10 check (probability between 0 and 100),
  owner_id         uuid references public.members(id) on delete set null,
  next_follow_up   date,
  lost_reason      text,
  client_id        uuid references public.clients(id) on delete set null,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists leads_stage_idx on public.leads(stage, updated_at desc);

-- =====================================================================
-- 6. Projects, team assignment, tasks, time
-- =====================================================================
create table if not exists public.projects (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 300),
  client_id     uuid references public.clients(id) on delete set null,
  service_id    uuid references public.services(id) on delete set null,
  status        text not null default 'planning'
                check (status in ('planning','active','on_hold','review','completed','cancelled')),
  billing_type  text not null default 'fixed' check (billing_type in ('fixed','retainer','hourly')),
  budget        numeric(14,2) not null default 0 check (budget >= 0),   -- contract value (monthly fee for retainers)
  priority      text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  start_date    date,
  due_date      date,
  completed_at  timestamptz,
  manager_id    uuid references public.members(id) on delete set null,
  progress      int not null default 0 check (progress between 0 and 100),
  description   text,
  tags          text[] not null default '{}',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists projects_status_idx on public.projects(status, due_date);
create index if not exists projects_client_idx on public.projects(client_id);

create table if not exists public.project_members (
  project_id  uuid not null references public.projects(id) on delete cascade,
  member_id   uuid not null references public.members(id) on delete cascade,
  added_at    timestamptz not null default now(),
  primary key (project_id, member_id)
);

create table if not exists public.tasks (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid references public.projects(id) on delete cascade,
  title              text not null check (char_length(title) between 1 and 300),
  description        text,
  status             text not null default 'todo'
                     check (status in ('todo','in_progress','review','blocked','done')),
  priority           text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  assignee_id        uuid references public.members(id) on delete set null,
  due_date           date,
  estimated_minutes  int check (estimated_minutes is null or estimated_minutes >= 0),
  completed_at       timestamptz,
  created_by         uuid default auth.uid() references public.members(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists tasks_assignee_idx on public.tasks(assignee_id, status);
create index if not exists tasks_project_idx on public.tasks(project_id);

create or replace function public.tasks_completed_at()
returns trigger language plpgsql as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.completed_at = coalesce(new.completed_at, now());
  elsif new.status <> 'done' then
    new.completed_at = null;
  end if;
  return new;
end $$;

create or replace function public.projects_completed_at()
returns trigger language plpgsql as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    new.completed_at = coalesce(new.completed_at, now());
    new.progress = 100;
  elsif new.status <> 'completed' then
    new.completed_at = null;
  end if;
  return new;
end $$;

create table if not exists public.time_entries (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null default auth.uid() references public.members(id) on delete cascade,
  project_id  uuid references public.projects(id) on delete set null,
  task_id     uuid references public.tasks(id) on delete set null,
  work_date   date not null default current_date,
  minutes     int not null check (minutes > 0 and minutes <= 1440),
  billable    boolean not null default true,
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists time_member_date_idx on public.time_entries(member_id, work_date desc);
create index if not exists time_project_idx on public.time_entries(project_id);

-- =====================================================================
-- 7. Products the company builds (AI tools, SaaS, plugins, templates)
-- =====================================================================
create table if not exists public.products (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(name) between 1 and 200),
  type           text not null default 'AI Tool',
  status         text not null default 'idea'
                 check (status in ('idea','building','beta','live','paused','sunset')),
  tagline        text,
  description    text,
  url            text,
  repo_url       text,
  tech_stack     text[] not null default '{}',
  pricing_model  text not null default 'subscription'
                 check (pricing_model in ('free','freemium','one_time','subscription','usage')),
  price          numeric(14,2) not null default 0 check (price >= 0),
  active_users   int not null default 0 check (active_users >= 0),
  mrr            numeric(14,2) not null default 0 check (mrr >= 0),
  owner_id       uuid references public.members(id) on delete set null,
  launched_on    date,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- =====================================================================
-- 8. Money: invoices, payments (income), expenses, subscriptions, payroll
-- =====================================================================
create table if not exists public.invoices (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique,
  client_id     uuid not null references public.clients(id) on delete restrict,
  project_id    uuid references public.projects(id) on delete set null,
  issue_date    date not null default current_date,
  due_date      date not null default (current_date + 15),
  status        text not null default 'draft' check (status in ('draft','sent','void')),
  subtotal      numeric(14,2) not null default 0,
  discount      numeric(14,2) not null default 0 check (discount >= 0),
  tax_rate      numeric(5,2) not null default 0 check (tax_rate between 0 and 100),
  tax_amount    numeric(14,2) not null default 0,
  total         numeric(14,2) not null default 0,
  currency      text not null default 'INR',
  notes         text,
  terms         text,
  created_by    uuid default auth.uid() references public.members(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists invoices_client_idx on public.invoices(client_id);
create index if not exists invoices_issue_idx on public.invoices(issue_date desc);

create table if not exists public.invoice_items (
  id           uuid primary key default gen_random_uuid(),
  invoice_id   uuid not null references public.invoices(id) on delete cascade,
  service_id   uuid references public.services(id) on delete set null,
  description  text not null,
  quantity     numeric(12,2) not null default 1 check (quantity > 0),
  unit_price   numeric(14,2) not null default 0 check (unit_price >= 0),
  amount       numeric(14,2) not null default 0,
  sort_order   int not null default 0
);
create index if not exists invoice_items_invoice_idx on public.invoice_items(invoice_id);

-- Revenue actually received (cash basis). Linked to an invoice, a product, or "other".
create table if not exists public.payments (
  id           uuid primary key default gen_random_uuid(),
  source       text not null default 'invoice' check (source in ('invoice','product','other')),
  invoice_id   uuid references public.invoices(id) on delete cascade,
  client_id    uuid references public.clients(id) on delete set null,
  product_id   uuid references public.products(id) on delete set null,
  amount       numeric(14,2) not null check (amount > 0),
  received_on  date not null default current_date,
  method       text not null default 'bank_transfer',
  reference    text,
  notes        text,
  recorded_by  uuid default auth.uid() references public.members(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists payments_received_idx on public.payments(received_on desc);
create index if not exists payments_invoice_idx on public.payments(invoice_id);

-- Invoice + amount paid + derived status, respecting the caller's RLS.
create or replace view public.invoice_summary with (security_invoker = true) as
select
  i.*,
  coalesce(p.paid, 0)::numeric(14,2)                      as amount_paid,
  greatest(i.total - coalesce(p.paid, 0), 0)::numeric(14,2) as balance,
  case
    when i.status = 'void'                         then 'void'
    when i.status = 'draft'                        then 'draft'
    when coalesce(p.paid, 0) >= i.total and i.total > 0 then 'paid'
    when i.due_date < current_date                 then 'overdue'
    when coalesce(p.paid, 0) > 0                   then 'partial'
    else 'sent'
  end as payment_status
from public.invoices i
left join (
  select invoice_id, sum(amount) as paid from public.payments where invoice_id is not null group by invoice_id
) p on p.invoice_id = i.id;

create table if not exists public.expenses (
  id              uuid primary key default gen_random_uuid(),
  category        text not null,
  description     text not null check (char_length(description) between 1 and 500),
  vendor          text,
  amount          numeric(14,2) not null check (amount > 0),
  spent_on        date not null default current_date,
  payment_method  text,
  project_id      uuid references public.projects(id) on delete set null,
  is_billable     boolean not null default false,
  is_recurring    boolean not null default false,
  receipt_url     text,
  status          text not null default 'pending'
                  check (status in ('pending','approved','rejected','reimbursed')),
  submitted_by    uuid default auth.uid() references public.members(id) on delete set null,
  approved_by     uuid references public.members(id) on delete set null,
  approved_at     timestamptz,
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists expenses_spent_idx on public.expenses(spent_on desc);
create index if not exists expenses_status_idx on public.expenses(status);

-- Software & tools the company PAYS for (Figma, Adobe, hosting, ChatGPT...).
create table if not exists public.subscriptions (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  vendor         text,
  category       text not null default 'Productivity',
  cost           numeric(14,2) not null default 0 check (cost >= 0),
  billing_cycle  text not null default 'monthly' check (billing_cycle in ('monthly','quarterly','yearly')),
  next_renewal   date,
  seats          int not null default 1 check (seats >= 0),
  owner_id       uuid references public.members(id) on delete set null,
  url            text,
  status         text not null default 'active' check (status in ('active','paused','cancelled')),
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.payroll (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references public.members(id) on delete cascade,
  period      date not null check (extract(day from period) = 1),   -- first day of the month
  base        numeric(14,2) not null default 0 check (base >= 0),
  bonus       numeric(14,2) not null default 0 check (bonus >= 0),
  deductions  numeric(14,2) not null default 0 check (deductions >= 0),
  net         numeric(14,2) generated always as (base + bonus - deductions) stored,
  status      text not null default 'pending' check (status in ('pending','paid')),
  paid_on     date,
  expense_id  uuid references public.expenses(id) on delete set null,
  notes       text,
  created_at  timestamptz not null default now(),
  unique (member_id, period)
);

-- =====================================================================
-- 9. Credential vault (secret is AES-256-GCM encrypted by the app)
-- =====================================================================
create table if not exists public.credentials (
  id                 uuid primary key default gen_random_uuid(),
  client_id          uuid references public.clients(id) on delete cascade,
  project_id         uuid references public.projects(id) on delete set null,
  label              text not null,
  kind               text not null default 'Other',
  login_url          text,
  username           text,
  secret_ciphertext  text not null,
  notes              text,
  last_rotated_at    timestamptz not null default now(),
  created_by         uuid default auth.uid() references public.members(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists credentials_client_idx on public.credentials(client_id);

create table if not exists public.credential_shares (
  id             uuid primary key default gen_random_uuid(),
  credential_id  uuid not null references public.credentials(id) on delete cascade,
  shared_with    text not null,
  contact        text,
  channel        text,
  purpose        text,
  shared_by      uuid default auth.uid() references public.members(id) on delete set null,
  shared_at      timestamptz not null default now(),
  revoked_at     timestamptz,
  created_at     timestamptz not null default now()
);
create index if not exists shares_credential_idx on public.credential_shares(credential_id);

-- =====================================================================
-- 10. Activity log (append-only audit trail)
-- =====================================================================
create table if not exists public.activity_log (
  id           bigint generated always as identity primary key,
  actor_id     uuid default auth.uid() references public.members(id) on delete set null,
  entity_type  text not null,
  entity_id    uuid,
  action       text not null,
  summary      text not null,
  meta         jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index if not exists activity_created_idx on public.activity_log(created_at desc);

-- =====================================================================
-- 11. Triggers
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['members','services','clients','leads','projects','tasks','products',
                           'invoices','expenses','subscriptions','credentials','company_settings','member_compensation']
  loop
    execute format('drop trigger if exists %I_updated_at on public.%I', t, t);
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

drop trigger if exists tasks_completed on public.tasks;
create trigger tasks_completed before insert or update of status on public.tasks
  for each row execute function public.tasks_completed_at();

drop trigger if exists projects_completed on public.projects;
create trigger projects_completed before insert or update of status on public.projects
  for each row execute function public.projects_completed_at();

-- =====================================================================
-- 12. First-run bootstrap: the very first signed-in user becomes Founder.
-- After that, only owners can add members (from the Team page).
-- =====================================================================
create or replace function public.claim_founder(p_full_name text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  u record;
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from public.members) then return false; end if;
  select id, email from auth.users where id = auth.uid() into u;
  insert into public.members (id, full_name, email, role, status, joined_on)
  values (u.id, coalesce(nullif(trim(p_full_name), ''), split_part(u.email, '@', 1)), u.email, 'founder', 'active', current_date);
  return true;
end $$;

create or replace function public.company_has_members()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members)
$$;

-- =====================================================================
-- 13. Row Level Security
-- =====================================================================
alter table public.members             enable row level security;
alter table public.member_compensation enable row level security;
alter table public.company_settings    enable row level security;
alter table public.services            enable row level security;
alter table public.clients             enable row level security;
alter table public.leads               enable row level security;
alter table public.projects            enable row level security;
alter table public.project_members     enable row level security;
alter table public.tasks               enable row level security;
alter table public.time_entries        enable row level security;
alter table public.products            enable row level security;
alter table public.invoices            enable row level security;
alter table public.invoice_items       enable row level security;
alter table public.payments            enable row level security;
alter table public.expenses            enable row level security;
alter table public.subscriptions       enable row level security;
alter table public.payroll             enable row level security;
alter table public.credentials         enable row level security;
alter table public.credential_shares   enable row level security;
alter table public.activity_log        enable row level security;

-- Members: everyone on the team sees the directory; owners manage it.
-- Owners cannot demote/remove a founder unless they are a founder themselves.
drop policy if exists members_read on public.members;
create policy members_read on public.members for select using (public.is_member());
drop policy if exists members_write on public.members;
create policy members_write on public.members for insert with check (public.is_owner());
drop policy if exists members_update on public.members;
create policy members_update on public.members for update
  using (public.is_owner() and (role not in ('founder','co_founder') or public.has_role(array['founder','co_founder'])))
  with check (public.is_owner() and (role not in ('founder','co_founder') or public.has_role(array['founder','co_founder'])));
drop policy if exists members_delete on public.members;
create policy members_delete on public.members for delete
  using (public.has_role(array['founder','co_founder']) and id <> auth.uid());

drop policy if exists comp_all on public.member_compensation;
create policy comp_all on public.member_compensation for all using (public.can_finance()) with check (public.can_finance());

drop policy if exists settings_read on public.company_settings;
create policy settings_read on public.company_settings for select using (public.is_member());
drop policy if exists settings_update on public.company_settings;
create policy settings_update on public.company_settings for update using (public.is_owner()) with check (public.is_owner());

-- Catalog, CRM, projects, products: whole team reads; managers write.
do $$
declare t text;
begin
  foreach t in array array['services','clients','leads','projects','project_members','products']
  loop
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select using (public.is_member())', t, t);
    execute format('drop policy if exists %I_write on public.%I', t, t);
    execute format('create policy %I_write on public.%I for all using (public.can_manage()) with check (public.can_manage())', t, t);
  end loop;
end $$;

-- Tasks: anyone can create; assignee/creator or managers can edit.
drop policy if exists tasks_read on public.tasks;
create policy tasks_read on public.tasks for select using (public.is_member());
drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks for insert with check (public.is_member());
drop policy if exists tasks_update on public.tasks;
create policy tasks_update on public.tasks for update
  using (public.can_manage() or assignee_id = auth.uid() or created_by = auth.uid())
  with check (public.is_member());
drop policy if exists tasks_delete on public.tasks;
create policy tasks_delete on public.tasks for delete using (public.can_manage() or created_by = auth.uid());

-- Time: you log your own; managers and finance see everyone's.
drop policy if exists time_read on public.time_entries;
create policy time_read on public.time_entries for select
  using (member_id = auth.uid() or public.can_manage() or public.can_finance());
drop policy if exists time_insert on public.time_entries;
create policy time_insert on public.time_entries for insert
  with check (public.is_member() and (member_id = auth.uid() or public.can_manage()));
drop policy if exists time_modify on public.time_entries;
create policy time_modify on public.time_entries for update
  using (member_id = auth.uid() or public.is_owner()) with check (member_id = auth.uid() or public.is_owner());
drop policy if exists time_delete on public.time_entries;
create policy time_delete on public.time_entries for delete using (member_id = auth.uid() or public.is_owner());

-- Invoices & items: finance writes; managers can also read (to see what's billed).
drop policy if exists invoices_read on public.invoices;
create policy invoices_read on public.invoices for select using (public.can_finance() or public.can_manage());
drop policy if exists invoices_write on public.invoices;
create policy invoices_write on public.invoices for all using (public.can_finance()) with check (public.can_finance());
drop policy if exists items_read on public.invoice_items;
create policy items_read on public.invoice_items for select using (public.can_finance() or public.can_manage());
drop policy if exists items_write on public.invoice_items;
create policy items_write on public.invoice_items for all using (public.can_finance()) with check (public.can_finance());

-- Payments & payroll: finance only.
drop policy if exists payments_all on public.payments;
create policy payments_all on public.payments for all using (public.can_finance()) with check (public.can_finance());
drop policy if exists payroll_all on public.payroll;
create policy payroll_all on public.payroll for all using (public.can_finance()) with check (public.can_finance());

-- Expenses: anyone submits (as pending); finance approves and sees all.
drop policy if exists expenses_read on public.expenses;
create policy expenses_read on public.expenses for select using (public.can_finance() or submitted_by = auth.uid());
drop policy if exists expenses_insert on public.expenses;
create policy expenses_insert on public.expenses for insert
  with check (public.is_member() and submitted_by = auth.uid() and (public.can_finance() or status = 'pending'));
drop policy if exists expenses_update on public.expenses;
create policy expenses_update on public.expenses for update
  using (public.can_finance() or (submitted_by = auth.uid() and status = 'pending'))
  with check (public.can_finance() or (submitted_by = auth.uid() and status = 'pending'));
drop policy if exists expenses_delete on public.expenses;
create policy expenses_delete on public.expenses for delete
  using (public.can_finance() or (submitted_by = auth.uid() and status = 'pending'));

-- Subscriptions: managers + finance.
drop policy if exists subs_all on public.subscriptions;
create policy subs_all on public.subscriptions for all
  using (public.can_manage() or public.can_finance()) with check (public.can_manage() or public.can_finance());

-- Vault: the whole team can use credentials; managers maintain them.
drop policy if exists creds_read on public.credentials;
create policy creds_read on public.credentials for select using (public.is_member());
drop policy if exists creds_write on public.credentials;
create policy creds_write on public.credentials for all using (public.can_manage()) with check (public.can_manage());
drop policy if exists shares_read on public.credential_shares;
create policy shares_read on public.credential_shares for select using (public.is_member());
drop policy if exists shares_insert on public.credential_shares;
create policy shares_insert on public.credential_shares for insert with check (public.is_member());
drop policy if exists shares_modify on public.credential_shares;
create policy shares_modify on public.credential_shares for update using (public.can_manage() or shared_by = auth.uid());
drop policy if exists shares_delete on public.credential_shares;
create policy shares_delete on public.credential_shares for delete using (public.can_manage());

-- Activity: append-only. Owners read everything; others read their own.
drop policy if exists activity_read on public.activity_log;
create policy activity_read on public.activity_log for select using (public.is_owner() or actor_id = auth.uid());
drop policy if exists activity_insert on public.activity_log;
create policy activity_insert on public.activity_log for insert with check (public.is_member() and actor_id = auth.uid());

-- =====================================================================
-- 14. Privileges (RLS decides WHICH rows; GRANTs decide table access)
-- =====================================================================
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;

grant select, insert, update, delete on
  public.members, public.member_compensation, public.services, public.clients, public.leads,
  public.projects, public.project_members, public.tasks, public.time_entries, public.products,
  public.invoices, public.invoice_items, public.payments, public.expenses, public.subscriptions,
  public.payroll, public.credentials, public.credential_shares
  to authenticated;
grant select, update on public.company_settings to authenticated;
grant select on public.invoice_summary to authenticated;
grant select, insert on public.activity_log to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant execute on function public.claim_founder(text), public.company_has_members(),
  public.next_invoice_number(), public.is_member(), public.has_role(text[]),
  public.current_app_role(), public.is_owner(), public.can_manage(), public.can_finance()
  to authenticated;

-- ===== Included from migrations/002_performance_and_integrity.sql =====
-- (Fresh installs get everything in one go. Existing installs: run the migration file.)

-- ---------- Indexes ----------
create index if not exists payments_client_idx        on public.payments(client_id);
create index if not exists payments_product_idx       on public.payments(product_id);
create index if not exists payments_source_date_idx   on public.payments(source, received_on);
create index if not exists expenses_status_date_idx   on public.expenses(status, spent_on);
create index if not exists expenses_submitter_idx     on public.expenses(submitted_by, spent_on desc);
create index if not exists expenses_project_idx       on public.expenses(project_id);
create index if not exists invoices_project_idx       on public.invoices(project_id);
create index if not exists invoices_status_due_idx    on public.invoices(status, due_date);
create index if not exists tasks_created_by_idx       on public.tasks(created_by);
create index if not exists tasks_status_due_idx       on public.tasks(status, due_date);
create index if not exists time_task_idx              on public.time_entries(task_id);
create index if not exists time_date_idx              on public.time_entries(work_date);
create index if not exists leads_owner_idx            on public.leads(owner_id);
create index if not exists project_members_member_idx on public.project_members(member_id);
create index if not exists projects_manager_idx       on public.projects(manager_id);
create index if not exists activity_actor_idx         on public.activity_log(actor_id, created_at desc);
create index if not exists payroll_period_idx         on public.payroll(period);

-- ---------- Money summary for any date range (one round trip) ----------
create or replace function public.finance_summary(p_from date, p_to date)
returns jsonb
language sql stable security invoker set search_path = public as $$
  with
  pay as (select amount, received_on, source, client_id, product_id from payments where received_on between p_from and p_to),
  exp as (select amount, spent_on, category from expenses where status in ('approved','reimbursed') and spent_on between p_from and p_to),
  months as (select to_char(m, 'YYYY-MM') as month from generate_series(date_trunc('month', p_from), date_trunc('month', p_to), interval '1 month') m)
  select jsonb_build_object(
    'revenue',  coalesce((select sum(amount) from pay), 0),
    'expenses', coalesce((select sum(amount) from exp), 0),
    'monthly', coalesce((
      select jsonb_agg(jsonb_build_object(
               'month', mo.month,
               'revenue',  coalesce((select sum(amount) from pay where to_char(received_on, 'YYYY-MM') = mo.month), 0),
               'expenses', coalesce((select sum(amount) from exp where to_char(spent_on, 'YYYY-MM') = mo.month), 0)
             ) order by mo.month)
      from months mo), '[]'::jsonb),
    'by_source',   coalesce((select jsonb_object_agg(source, total) from (select source, sum(amount) total from pay group by source) s), '{}'::jsonb),
    'by_client',   coalesce((select jsonb_object_agg(client_id, total) from (select client_id, sum(amount) total from pay where client_id is not null group by client_id) s), '{}'::jsonb),
    'by_product',  coalesce((select jsonb_object_agg(product_id, total) from (select product_id, sum(amount) total from pay where product_id is not null group by product_id) s), '{}'::jsonb),
    'by_category', coalesce((select jsonb_object_agg(category, total) from (select category, sum(amount) total from exp group by category) s), '{}'::jsonb),
    'recurring_expenses', coalesce((select sum(amount) from expenses where status in ('approved','reimbursed') and is_recurring and spent_on between p_from and p_to), 0)
  )
$$;

-- ---------- Billed (ex-tax line items) by service category ----------
create or replace function public.billed_by_service(p_from date, p_to date)
returns table (category text, amount numeric)
language sql stable security invoker set search_path = public as $$
  select coalesce(s.category, 'Other / custom') as category, sum(ii.amount)::numeric as amount
  from invoice_items ii
  join invoices i on i.id = ii.invoice_id
  left join services s on s.id = ii.service_id
  where i.status = 'sent' and i.issue_date between p_from and p_to
  group by 1
  order by 2 desc
$$;

-- ---------- Invoice / receivables numbers ----------
create or replace function public.invoice_stats()
returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'outstanding',       coalesce(sum(balance) filter (where payment_status in ('sent','partial','overdue')), 0),
    'outstanding_count', count(*) filter (where payment_status in ('sent','partial','overdue')),
    'overdue',           coalesce(sum(balance) filter (where payment_status = 'overdue'), 0),
    'overdue_count',     count(*) filter (where payment_status = 'overdue'),
    'drafts',            count(*) filter (where payment_status = 'draft'),
    'total_count',       count(*),
    'aging', jsonb_build_array(
      jsonb_build_object('label','Not yet due',     'amount', coalesce(sum(balance) filter (where payment_status in ('sent','partial') ), 0), 'count', count(*) filter (where payment_status in ('sent','partial'))),
      jsonb_build_object('label','1–30 days late',  'amount', coalesce(sum(balance) filter (where payment_status = 'overdue' and current_date - due_date between 1 and 30), 0),  'count', count(*) filter (where payment_status = 'overdue' and current_date - due_date between 1 and 30)),
      jsonb_build_object('label','31–60 days late', 'amount', coalesce(sum(balance) filter (where payment_status = 'overdue' and current_date - due_date between 31 and 60), 0), 'count', count(*) filter (where payment_status = 'overdue' and current_date - due_date between 31 and 60)),
      jsonb_build_object('label','61–90 days late', 'amount', coalesce(sum(balance) filter (where payment_status = 'overdue' and current_date - due_date between 61 and 90), 0), 'count', count(*) filter (where payment_status = 'overdue' and current_date - due_date between 61 and 90)),
      jsonb_build_object('label','90+ days late',   'amount', coalesce(sum(balance) filter (where payment_status = 'overdue' and current_date - due_date > 90), 0),            'count', count(*) filter (where payment_status = 'overdue' and current_date - due_date > 90))
    )
  )
  from invoice_summary
$$;

-- ---------- Per-client money ----------
create or replace function public.client_stats()
returns table (client_id uuid, billed numeric, paid numeric, outstanding numeric, overdue_count bigint)
language sql stable security invoker set search_path = public as $$
  select client_id,
         coalesce(sum(total)       filter (where payment_status not in ('draft','void')), 0),
         coalesce(sum(amount_paid) filter (where payment_status <> 'void'), 0),
         coalesce(sum(balance)     filter (where payment_status in ('sent','partial','overdue')), 0),
         count(*) filter (where payment_status = 'overdue')
  from invoice_summary
  group by client_id
$$;

-- ---------- Per-project hours, costs and billing ----------
create or replace function public.project_stats(p_project uuid default null)
returns table (project_id uuid, minutes bigint, billable_minutes bigint, labour_cost numeric, expenses numeric, billed numeric, received numeric, outstanding numeric)
language sql stable security invoker set search_path = public as $$
  with t as (
    select te.project_id,
           sum(te.minutes)::bigint as minutes,
           sum(te.minutes) filter (where te.billable)::bigint as billable_minutes,
           sum(te.minutes / 60.0 * coalesce(mc.hourly_cost, 0)) as labour_cost
    from time_entries te
    left join member_compensation mc on mc.member_id = te.member_id
    where te.project_id is not null and (p_project is null or te.project_id = p_project)
    group by te.project_id
  ),
  e as (
    select project_id, sum(amount) as expenses
    from expenses
    where status in ('approved','reimbursed') and project_id is not null and (p_project is null or project_id = p_project)
    group by project_id
  ),
  i as (
    select project_id,
           sum(subtotal - discount) filter (where payment_status not in ('draft','void')) as billed,
           sum(amount_paid) filter (where payment_status <> 'void') as received,
           sum(balance) filter (where payment_status in ('sent','partial','overdue')) as outstanding
    from invoice_summary
    where project_id is not null and (p_project is null or project_id = p_project)
    group by project_id
  ),
  ids as (select project_id from t union select project_id from e union select project_id from i)
  select ids.project_id,
         coalesce(t.minutes, 0), coalesce(t.billable_minutes, 0), coalesce(t.labour_cost, 0)::numeric,
         coalesce(e.expenses, 0)::numeric, coalesce(i.billed, 0)::numeric, coalesce(i.received, 0)::numeric, coalesce(i.outstanding, 0)::numeric
  from ids
  left join t on t.project_id = ids.project_id
  left join e on e.project_id = ids.project_id
  left join i on i.project_id = ids.project_id
$$;

-- ---------- Time totals by day / member / month ----------
create or replace function public.time_summary(p_from date, p_to date, p_member uuid default null, p_project uuid default null)
returns jsonb
language sql stable security invoker set search_path = public as $$
  with t as (
    select member_id, work_date, minutes, billable from time_entries
    where work_date between p_from and p_to
      and (p_member is null or member_id = p_member)
      and (p_project is null or project_id = p_project)
  )
  select jsonb_build_object(
    'minutes',          coalesce((select sum(minutes) from t), 0),
    'billable_minutes', coalesce((select sum(minutes) from t where billable), 0),
    'count',            (select count(*) from t),
    'by_day',    coalesce((select jsonb_object_agg(d, m) from (select work_date::text d, sum(minutes) m from t group by work_date) x), '{}'::jsonb),
    'by_month',  coalesce((select jsonb_object_agg(mo, m) from (select to_char(work_date, 'YYYY-MM') mo, sum(minutes) m from t group by 1) x), '{}'::jsonb),
    'by_member', coalesce((select jsonb_object_agg(member_id, jsonb_build_object('minutes', m, 'billable', b))
                           from (select member_id, sum(minutes) m, coalesce(sum(minutes) filter (where billable), 0) b from t group by member_id) x), '{}'::jsonb)
  )
$$;

-- ---------- Sidebar badges in one call ----------
create or replace function public.sidebar_counts()
returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'my_open_tasks',    (select count(*) from tasks where assignee_id = auth.uid() and status <> 'done'),
    'pending_expenses', case when public.can_finance() then (select count(*) from expenses where status = 'pending') else 0 end,
    'overdue_invoices', case when public.can_finance() or public.can_manage() then (select count(*) from invoice_summary where payment_status = 'overdue') else 0 end
  )
$$;

-- ---------- Atomic invoice save (header + all line items in one transaction) ----------
create or replace function public.save_invoice(p_id uuid, p_header jsonb, p_items jsonb)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid := p_id;
  v_number text;
  v_currency text;
begin
  if not public.can_finance() then
    raise exception 'You don''t have permission to do that' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one line item';
  end if;

  if v_id is null then
    v_number := public.next_invoice_number();
    select currency into v_currency from company_settings where id = 1;
    insert into invoices (number, client_id, project_id, issue_date, due_date, status, subtotal, discount, tax_rate, tax_amount, total, currency, notes, terms)
    values (
      v_number,
      (p_header->>'client_id')::uuid,
      nullif(p_header->>'project_id', '')::uuid,
      (p_header->>'issue_date')::date,
      (p_header->>'due_date')::date,
      p_header->>'status',
      (p_header->>'subtotal')::numeric,
      (p_header->>'discount')::numeric,
      (p_header->>'tax_rate')::numeric,
      (p_header->>'tax_amount')::numeric,
      (p_header->>'total')::numeric,
      coalesce(v_currency, 'INR'),
      p_header->>'notes',
      p_header->>'terms'
    )
    returning id into v_id;
  else
    if exists (select 1 from invoices where id = v_id and status = 'void') then
      raise exception 'Void invoices can''t be edited';
    end if;
    update invoices set
      client_id  = (p_header->>'client_id')::uuid,
      project_id = nullif(p_header->>'project_id', '')::uuid,
      issue_date = (p_header->>'issue_date')::date,
      due_date   = (p_header->>'due_date')::date,
      status     = p_header->>'status',
      subtotal   = (p_header->>'subtotal')::numeric,
      discount   = (p_header->>'discount')::numeric,
      tax_rate   = (p_header->>'tax_rate')::numeric,
      tax_amount = (p_header->>'tax_amount')::numeric,
      total      = (p_header->>'total')::numeric,
      notes      = p_header->>'notes',
      terms      = p_header->>'terms'
    where id = v_id;
    if not found then
      raise exception 'Invoice not found';
    end if;
    delete from invoice_items where invoice_id = v_id;
  end if;

  insert into invoice_items (invoice_id, service_id, description, quantity, unit_price, amount, sort_order)
  select v_id,
         nullif(it->>'service_id', '')::uuid,
         it->>'description',
         (it->>'quantity')::numeric,
         (it->>'unit_price')::numeric,
         (it->>'amount')::numeric,
         ord - 1
  from jsonb_array_elements(p_items) with ordinality as x(it, ord);

  return v_id;
end $$;

-- ---------- Atomic payslip payment (expense + payslip update together) ----------
create or replace function public.pay_payroll(p_id uuid)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  r record;
  v_expense uuid;
begin
  if not public.can_finance() then
    raise exception 'You don''t have permission to do that' using errcode = '42501';
  end if;
  select p.*, m.full_name into r
  from payroll p join members m on m.id = p.member_id
  where p.id = p_id
  for update of p;
  if not found then raise exception 'Payslip not found'; end if;
  if r.status = 'paid' then return r.expense_id; end if;

  insert into expenses (category, description, amount, spent_on, payment_method, is_recurring, status, submitted_by, approved_by, approved_at)
  values ('Salaries & Payroll',
          'Salary — ' || r.full_name || ' (' || to_char(r.period, 'Mon YYYY') || ')',
          r.net, current_date, 'Bank transfer', true, 'approved', auth.uid(), auth.uid(), now())
  returning id into v_expense;

  update payroll set status = 'paid', paid_on = current_date, expense_id = v_expense where id = p_id;
  return v_expense;
end $$;

grant execute on function
  public.finance_summary(date, date),
  public.billed_by_service(date, date),
  public.invoice_stats(),
  public.client_stats(),
  public.project_stats(uuid),
  public.time_summary(date, date, uuid, uuid),
  public.sidebar_counts(),
  public.save_invoice(uuid, jsonb, jsonb),
  public.pay_payroll(uuid)
to authenticated;

-- ---------- Leads: record when a deal was won / lost ----------
-- ("Won this month" used to rely on updated_at, which changes on any edit.)
alter table public.leads add column if not exists closed_at timestamptz;
update public.leads set closed_at = updated_at where stage in ('won','lost') and closed_at is null;

create or replace function public.leads_closed_at()
returns trigger language plpgsql as $$
begin
  if new.stage in ('won','lost') and (tg_op = 'INSERT' or old.stage is distinct from new.stage) then
    new.closed_at = now();
  elsif new.stage not in ('won','lost') then
    new.closed_at = null;
  end if;
  return new;
end $$;

drop trigger if exists leads_closed on public.leads;
create trigger leads_closed before insert or update of stage on public.leads
  for each row execute function public.leads_closed_at();
create index if not exists leads_closed_idx on public.leads(stage, closed_at desc);

-- ---------- Use India time for "today" inside the database ----------
-- (Overdue checks use current_date; UTC would be a day behind until 05:30 IST.)
do $$
begin
  execute format('alter database %I set timezone to %L', current_database(), 'Asia/Kolkata');
exception when others then
  raise notice 'Could not set database timezone (%), continuing', sqlerrm;
end $$;
