-- =====================================================================
-- ByteVitals — migration 002: performance + data integrity
--
-- What this adds:
--   • SQL aggregate functions so the dashboard, reports and lists compute
--     totals inside Postgres (fast, and never cut off by the API's
--     1,000-row limit).
--   • Atomic functions for saving invoices and paying payslips, so a
--     failure half-way can never leave broken data.
--   • Extra indexes for the queries the app runs most.
--
-- Safe to run more than once. Supabase → SQL Editor → paste → Run.
-- Every function is SECURITY INVOKER, so Row Level Security still
-- applies: people only ever get totals for data they're allowed to see.
-- =====================================================================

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
