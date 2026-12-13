-- ByteVitals — install check. Paste in Supabase → SQL Editor → Run.
-- Every row should say ✅. Anything ❌ means the reset script didn't finish.
with expected_tables(name) as (values
  ('members'),('member_compensation'),('company_settings'),('services'),('clients'),('leads'),
  ('projects'),('project_members'),('tasks'),('time_entries'),('products'),('invoices'),
  ('invoice_items'),('payments'),('expenses'),('subscriptions'),('payroll'),
  ('credentials'),('credential_shares'),('activity_log')
),
checks as (
  select 'Table: ' || e.name as check_name,
         exists (select 1 from pg_tables t where t.schemaname = 'public' and t.tablename = e.name and t.rowsecurity) as ok
  from expected_tables e
  union all
  select 'Old WorkLog "websites" table removed', to_regclass('public.websites') is null
  union all
  select 'tasks table is the new ByteVitals version', exists (select 1 from information_schema.columns where table_schema='public' and table_name='tasks' and column_name='assignee_id')
  union all
  select 'View: invoice_summary', to_regclass('public.invoice_summary') is not null
  union all
  select 'Function: claim_founder', exists (select 1 from pg_proc where proname = 'claim_founder')
  union all
  select 'Function: next_invoice_number', exists (select 1 from pg_proc where proname = 'next_invoice_number')
  union all
  select 'Migration 002: ' || f, exists (select 1 from pg_proc where proname = f)
  from unnest(array['finance_summary','billed_by_service','invoice_stats','client_stats','project_stats','time_summary','sidebar_counts','save_invoice','pay_payroll']) f
  union all
  select 'Migration 002: leads.closed_at column', exists (select 1 from information_schema.columns where table_schema='public' and table_name='leads' and column_name='closed_at')
  union all
  select 'Company settings row exists', case when to_regclass('public.company_settings') is null then false
         else (xpath('/row/c/text()', query_to_xml('select count(*) as c from public.company_settings where id = 1', false, true, '')))[1]::text::int > 0 end
  union all
  select 'Invoice prefix is BV-', case when to_regclass('public.company_settings') is null then false
         else (xpath('/row/c/text()', query_to_xml('select count(*) as c from public.company_settings where id = 1 and invoice_prefix = ''BV-''', false, true, '')))[1]::text::int > 0 end
)
select case when ok then '✅' else '❌' end as status, check_name from checks
union all
select 'ℹ️', 'Login users in auth: ' || (select count(*) from auth.users)::text
union all
select 'ℹ️', 'Team members set up (0 is normal until your first login): ' || coalesce(case when to_regclass('public.members') is not null then (xpath('/row/c/text()', query_to_xml('select count(*) as c from public.members', false, true, '')))[1]::text::int end, 0)::text;
