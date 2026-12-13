-- =====================================================================
-- ByteVitals — OPTIONAL demo data
-- Fills the panel with ~12 months of realistic sample data so you can
-- see the dashboard and reports working. Run AFTER schema.sql.
--
-- ⚠ Only run this on an empty/test project. To remove demo data later,
--   run the "Clean up" block at the bottom.
-- =====================================================================

-- ---------- Company ----------
update public.company_settings set
  name = 'ByteVitals',
  legal_name = 'ByteVitals',
  tagline = 'Websites, stores, AI tools & brands',
  email = 'hello@bytevitals.com',
  phone = '+91 98765 43210',
  website = 'https://bytevitals.com',
  address = 'Your office address — update in Settings',
  gstin = null,
  monthly_revenue_target = 600000,
  monthly_expense_budget = 350000,
  bank_details = 'Bank name · A/C number · IFSC — update in Settings',
  invoice_prefix = 'BV-',
  invoice_notes = 'Thank you for choosing ByteVitals!'
where id = 1;

-- ---------- Services & pricing ----------
insert into public.services (category, name, description, billing_type, price, unit, cost_estimate, delivery_days, features, sort_order) values
 ('Website Development', 'Business Website (WordPress)', '5–8 page responsive website on WordPress + Elementor', 'one_time', 45000, null, 18000, 21, '{"Up to 8 pages","Mobile responsive","On-page SEO basics","Contact forms","1 month support"}', 1),
 ('Website Development', 'Custom Web App (Next.js)', 'Custom React / Next.js build with CMS or Supabase backend', 'one_time', 180000, null, 80000, 45, '{"Custom design","Next.js + TypeScript","Admin dashboard","API integrations"}', 2),
 ('Shopify Store', 'Shopify Starter Store', 'Theme setup, 25 products, payments and shipping', 'one_time', 35000, null, 14000, 14, '{"Theme customisation","25 products uploaded","Payment gateway","Shipping rules"}', 1),
 ('Shopify Store', 'Shopify Plus Custom Store', 'Custom theme, apps and conversion optimisation', 'one_time', 150000, null, 60000, 40, '{"Custom Liquid theme","App integrations","Speed optimisation","CRO audit"}', 2),
 ('E-commerce', 'WooCommerce Store', 'Full WooCommerce store with payment + GST invoices', 'one_time', 60000, null, 25000, 25, '{"Unlimited products","Razorpay / Stripe","GST invoices","Order emails"}', 1),
 ('AI Tools & Automation', 'AI Chatbot Integration', 'Custom AI assistant trained on your business content', 'one_time', 55000, null, 15000, 15, '{"Trained on your docs","Website widget","WhatsApp option","Lead capture"}', 1),
 ('AI Tools & Automation', 'Workflow Automation', 'Zapier / n8n / custom AI automations', 'hourly', 2500, 'per hour', 900, null, '{"Process audit","Automation build","Documentation"}', 2),
 ('SEO', 'SEO Growth Retainer', 'Monthly technical + content SEO', 'monthly', 25000, 'per month', 9000, null, '{"Technical audit","8 blog posts","Backlinks","Monthly report"}', 1),
 ('SEO', 'Local SEO Setup', 'Google Business Profile + local citations', 'one_time', 15000, null, 5000, 10, '{"GBP optimisation","30 citations","Review strategy"}', 2),
 ('Logo & Branding', 'Logo Design', '3 concepts, unlimited revisions on chosen concept', 'one_time', 12000, null, 4000, 7, '{"3 concepts","Source files","Brand colours"}', 1),
 ('Logo & Branding', 'Complete Brand Identity', 'Logo, brand guide, stationery and social kit', 'one_time', 40000, null, 15000, 21, '{"Logo suite","Brand guidelines PDF","Stationery","Social media kit"}', 2),
 ('UI/UX Design', 'App / Website UI Design (Figma)', 'Research, wireframes and high-fidelity UI', 'one_time', 50000, null, 20000, 20, '{"User flows","Wireframes","Hi-fi Figma screens","Clickable prototype"}', 1),
 ('Maintenance & Support', 'Website Care Plan', 'Updates, backups, uptime and security monitoring', 'monthly', 5000, 'per month', 1500, null, '{"Weekly updates","Daily backups","Uptime monitoring","2h edits"}', 1),
 ('Video Editing', 'Short-form Reels Pack', '10 edited reels / shorts per month', 'monthly', 18000, 'per month', 8000, null, '{"10 reels","Captions","Music licensing","2 revisions each"}', 1),
 ('Video Editing', 'Brand / Product Video', '60–90s product or brand film edit', 'per_unit', 15000, 'per video', 6000, 7, '{"Script assist","Motion graphics","Colour grading"}', 2),
 ('Product Photoshoot', 'Studio Product Photoshoot', 'Professional studio shoot on white + lifestyle', 'per_unit', 600, 'per image', 250, 5, '{"White background","Retouching","Web-optimised"}', 1),
 ('Product Photoshoot', 'AI Product Photoshoot', 'Raw product photo → AI-generated lifestyle scenes', 'per_unit', 350, 'per image', 80, 3, '{"From your raw photo","Custom scenes","Unlimited backgrounds","Upscaled 4K"}', 2);

-- ---------- Clients ----------
insert into public.clients (name, contact_name, email, phone, website, industry, city, source, status, tags) values
 ('Arjoni Jewels',        'Neha Arora',     'neha@arjoni.in',        '+91 98100 11111', 'https://arjoni.in',         'Jewellery',      'Jaipur',    'Referral',  'active',     '{shopify}'),
 ('GreenLeaf Organics',   'Rahul Mehta',    'rahul@greenleaf.co',    '+91 98100 22222', 'https://greenleaf.co',      'Food & Beverage','Pune',      'Instagram', 'active',     '{ecommerce,seo}'),
 ('UrbanNest Realty',     'Sana Khan',      'sana@urbannest.in',     '+91 98100 33333', 'https://urbannest.in',      'Real Estate',    'Noida',     'Website',   'active',     '{wordpress}'),
 ('FitFuel Nutrition',    'Arjun Singh',    'arjun@fitfuel.in',      '+91 98100 44444', 'https://fitfuel.in',        'Health',         'Delhi',     'LinkedIn',  'active',     '{shopify,video}'),
 ('Kolam Crafts',         'Priya Iyer',     'priya@kolamcrafts.com', '+91 98100 55555', 'https://kolamcrafts.com',   'Handicrafts',    'Chennai',   'Referral',  'active',     '{shopify}'),
 ('EduSpark Academy',     'Vikram Rao',     'vikram@eduspark.in',    '+91 98100 66666', 'https://eduspark.in',       'Education',      'Bengaluru', 'Google Ads','active',     '{nextjs,ai}'),
 ('Brewbay Cafe',         'Ishita Das',     'ishita@brewbay.in',     '+91 98100 77777', null,                        'Hospitality',    'Kolkata',   'Walk-in',   'onboarding', '{branding}'),
 ('Nomad Gear Co.',       'Karan Malhotra', 'karan@nomadgear.co',    '+91 98100 88888', 'https://nomadgear.co',      'Outdoor Retail', 'Gurugram',  'Website',   'paused',     '{ecommerce}');

-- ---------- Products the company built ----------
insert into public.products (name, type, status, tagline, url, tech_stack, pricing_model, price, active_users, mrr, launched_on) values
 ('PageFrame',      'SaaS',         'live',     'Full-page website screenshots in one click', 'https://pageframe.app', '{Next.js,Puppeteer,Vercel}', 'freemium',     499, 1240, 38000, current_date - 200),
 ('CaptionCraft AI','AI Tool',      'beta',     'AI captions & hashtags for reels',           'https://captioncraft.ai','{Next.js,OpenAI,Supabase}', 'subscription', 299, 310,  9200,  current_date - 60),
 ('ShopLens',       'Shopify App',  'building', 'Product photo enhancer for Shopify stores',  null,                    '{Remix,Shopify,Python}',    'usage',        0,   0,    0,     null),
 ('Elementor Kit Pro','Template',   'live',     'Premium Elementor template kits',            'https://kits.bytevitals.com','{WordPress,Elementor}','one_time',   2499, 180,  0,     current_date - 400);

-- ---------- Projects ----------
insert into public.projects (name, client_id, service_id, status, billing_type, budget, priority, start_date, due_date, progress, description)
select p.name, c.id, s.id, p.status, p.billing, p.budget, p.priority, current_date + p.start_off, current_date + p.due_off, p.progress, p.descr
from (values
 ('Arjoni Shopify Store Revamp',  'Arjoni Jewels',      'Shopify Plus Custom Store',        'active',    'fixed',    150000, 'high',   -40,  20,  65, 'Custom Milano theme rebuild + speed'),
 ('GreenLeaf SEO Retainer',       'GreenLeaf Organics', 'SEO Growth Retainer',              'active',    'retainer', 25000,  'medium', -300, null, 50, 'Monthly SEO retainer'),
 ('GreenLeaf WooCommerce Store',  'GreenLeaf Organics', 'WooCommerce Store',                'completed', 'fixed',    60000,  'medium', -320, -250, 100,'Store launch'),
 ('UrbanNest Website',            'UrbanNest Realty',   'Business Website (WordPress)',     'review',    'fixed',    45000,  'medium', -25,  5,   90, 'Property listing website'),
 ('FitFuel Reels Retainer',       'FitFuel Nutrition',  'Short-form Reels Pack',            'active',    'retainer', 18000,  'medium', -150, null, 40, '10 reels per month'),
 ('FitFuel AI Product Shoot',     'FitFuel Nutrition',  'AI Product Photoshoot',            'completed', 'fixed',    42000,  'low',    -90,  -70, 100, '120 AI product images'),
 ('Kolam Crafts Shopify Store',   'Kolam Crafts',       'Shopify Starter Store',            'completed', 'fixed',    35000,  'medium', -140, -110, 100,'Starter store'),
 ('EduSpark Learning Portal',     'EduSpark Academy',   'Custom Web App (Next.js)',         'active',    'fixed',    180000, 'urgent', -60,  30,  45, 'Next.js + Supabase LMS'),
 ('EduSpark AI Tutor Bot',        'EduSpark Academy',   'AI Chatbot Integration',           'planning',  'fixed',    55000,  'high',   10,   40,  0,  'AI doubt-solving bot'),
 ('Brewbay Brand Identity',       'Brewbay Cafe',       'Complete Brand Identity',          'active',    'fixed',    40000,  'medium', -10,  12,  30, 'Logo + brand kit'),
 ('Care Plans (all clients)',     'UrbanNest Realty',   'Website Care Plan',                'active',    'retainer', 5000,   'low',    -330, null, 50, 'Maintenance retainer')
) as p(name, client, service, status, billing, budget, priority, start_off, due_off, progress, descr)
join public.clients c on c.name = p.client
join public.services s on s.name = p.service;

-- ---------- Leads / pipeline ----------
insert into public.leads (title, contact_name, company, email, source, service_id, estimated_value, stage, probability, next_follow_up)
select l.title, l.contact, l.company, l.email, l.source, s.id, l.value, l.stage, l.prob, current_date + l.fu
from (values
 ('D2C skincare Shopify store',      'Meera Joshi',  'GlowRoot',        'meera@glowroot.in',   'Instagram', 'Shopify Plus Custom Store', 160000, 'proposal',    50, 2),
 ('Restaurant chain website + SEO',  'Amit Bansal',  'Tandoor Tales',   'amit@tandoortales.in','Referral',  'Business Website (WordPress)', 70000, 'negotiation', 75, 1),
 ('AI support bot for SaaS',         'Rohan Gupta',  'Billify',         'rohan@billify.io',    'LinkedIn',  'AI Chatbot Integration', 90000, 'qualified',   30, 4),
 ('Monthly reels for gym',           'Tina Paul',    'IronHouse Gym',   'tina@ironhouse.in',   'Website',   'Short-form Reels Pack',  54000, 'contacted',   20, 3),
 ('Product shoot – 300 SKUs',        'Farhan Ali',   'Zaika Spices',    'farhan@zaika.in',     'Google Ads','AI Product Photoshoot',  105000,'new',         10, 1),
 ('Logo for fintech startup',        'Sneha Kapoor', 'PaisaPal',        'sneha@paisapal.in',   'Referral',  'Logo Design',            12000, 'won',        100, null),
 ('UI redesign for edtech app',      'Dev Sharma',   'LearnLoop',       'dev@learnloop.in',    'Website',   'App / Website UI Design (Figma)', 50000, 'lost', 0, null)
) as l(title, contact, company, email, source, service, value, stage, prob, fu)
join public.services s on s.name = l.service;

-- ---------- Invoices: one per project milestone/month over the last 12 months ----------
do $$
declare
  pr record;
  m int;
  inv_id uuid;
  n int := 1001;
  amt numeric;
  issue date;
begin
  for pr in select p.*, s.id as sid, s.name as sname from public.projects p left join public.services s on s.id = p.service_id loop
    if pr.billing_type = 'retainer' then
      -- monthly invoices for retainers, last 11 months
      for m in 0..10 loop
        issue := (date_trunc('month', current_date) - (m || ' months')::interval)::date + 2;
        if issue < coalesce(pr.start_date, issue) then continue; end if;
        amt := pr.budget;
        insert into public.invoices (number, client_id, project_id, issue_date, due_date, status, subtotal, tax_rate, tax_amount, total)
        values ('BV-' || n, pr.client_id, pr.id, issue, issue + 15, 'sent', amt, 18, round(amt*0.18,2), round(amt*1.18,2))
        returning id into inv_id;
        insert into public.invoice_items (invoice_id, service_id, description, quantity, unit_price, amount)
        values (inv_id, pr.sid, pr.sname || ' — ' || to_char(issue, 'Mon YYYY'), 1, amt, amt);
        -- most are paid ~10 days later; the current month's is still open
        if m > 0 then
          insert into public.payments (source, invoice_id, client_id, amount, received_on, method, reference)
          values ('invoice', inv_id, pr.client_id, round(amt*1.18,2), least(issue + 10, current_date), 'upi', 'UPI' || n);
        end if;
        n := n + 1;
      end loop;
    elsif pr.status <> 'planning' then
      -- fixed projects: 50% advance + 50% on completion
      issue := coalesce(pr.start_date, current_date);
      amt := round(pr.budget * 0.5, 2);
      insert into public.invoices (number, client_id, project_id, issue_date, due_date, status, subtotal, tax_rate, tax_amount, total)
      values ('BV-' || n, pr.client_id, pr.id, issue, issue + 7, 'sent', amt, 18, round(amt*0.18,2), round(amt*1.18,2))
      returning id into inv_id;
      insert into public.invoice_items (invoice_id, service_id, description, quantity, unit_price, amount)
      values (inv_id, pr.sid, pr.name || ' — 50% advance', 1, amt, amt);
      insert into public.payments (source, invoice_id, client_id, amount, received_on, method, reference)
      values ('invoice', inv_id, pr.client_id, round(amt*1.18,2), least(issue + 3, current_date), 'bank_transfer', 'NEFT' || n);
      n := n + 1;

      if pr.status in ('completed', 'review') then
        issue := coalesce(pr.due_date, current_date) ;
        if issue > current_date then issue := current_date - 3; end if;
        insert into public.invoices (number, client_id, project_id, issue_date, due_date, status, subtotal, tax_rate, tax_amount, total)
        values ('BV-' || n, pr.client_id, pr.id, issue, issue + 7, 'sent', amt, 18, round(amt*0.18,2), round(amt*1.18,2))
        returning id into inv_id;
        insert into public.invoice_items (invoice_id, service_id, description, quantity, unit_price, amount)
        values (inv_id, pr.sid, pr.name || ' — final 50%', 1, amt, amt);
        if pr.status = 'completed' then
          insert into public.payments (source, invoice_id, client_id, amount, received_on, method, reference)
          values ('invoice', inv_id, pr.client_id, round(amt*1.18,2), least(issue + 6, current_date), 'bank_transfer', 'NEFT' || n);
        end if;
        n := n + 1;
      end if;
    end if;
  end loop;
  update public.company_settings set next_invoice_number = n where id = 1;
end $$;

-- ---------- Past one-off projects (completed & paid), growing over the year ----------
do $$
declare
  g int; k int; inv_id uuid; proj_id uuid; svc record; cl record;
  n int := (select next_invoice_number from public.company_settings where id = 1);
  amt numeric; issue date;
begin
  for g in 1..11 loop
    for k in 1..(3 + (11 - g) / 3) loop
      select * into svc from public.services where billing_type in ('one_time','per_unit') order by random() limit 1;
      select * into cl from public.clients where status <> 'onboarding' order by random() limit 1;
      issue := (date_trunc('month', current_date) - (g || ' months')::interval)::date + (k * 7);
      amt := case when svc.billing_type = 'per_unit' and svc.price < 2000 then svc.price * (60 + floor(random() * 90))::int
                  when svc.billing_type = 'per_unit' then svc.price * (2 + floor(random() * 4))::int
                  else svc.price end;
      amt := round((amt * (0.9 + random() * 0.4))::numeric, -2);
      insert into public.projects (name, client_id, service_id, status, billing_type, budget, start_date, due_date, progress)
      values (cl.name || ' — ' || svc.name, cl.id, svc.id, 'completed', 'fixed', amt, issue - 20, issue, 100)
      returning id into proj_id;
      insert into public.invoices (number, client_id, project_id, issue_date, due_date, status, subtotal, tax_rate, tax_amount, total)
      values ('BV-' || n, cl.id, proj_id, issue, issue + 15, 'sent', amt, 18, round(amt*0.18,2), round(amt*1.18,2))
      returning id into inv_id;
      insert into public.invoice_items (invoice_id, service_id, description, quantity, unit_price, amount)
      values (inv_id, svc.id, svc.name, 1, amt, amt);
      insert into public.payments (source, invoice_id, client_id, amount, received_on, method, reference)
      values ('invoice', inv_id, cl.id, round(amt*1.18,2), least(issue + 8, current_date), 'bank_transfer', 'NEFT' || n);
      n := n + 1;
    end loop;
  end loop;
  update public.company_settings set next_invoice_number = n where id = 1;
end $$;

-- ---------- Product revenue (monthly, growing) ----------
insert into public.payments (source, product_id, amount, received_on, method, reference, notes)
select 'product', p.id, round(p.mrr * (0.45 + 0.05 * (11 - g)) , 2),
       (date_trunc('month', current_date) - (g || ' months')::interval)::date + 1, 'stripe', 'Stripe payout', 'Monthly payout'
from public.products p, generate_series(0, 11) g
where p.mrr > 0 and (p.launched_on is null or (date_trunc('month', current_date) - (g || ' months')::interval)::date >= p.launched_on);

-- ---------- Expenses over 12 months ----------
insert into public.expenses (category, description, vendor, amount, spent_on, payment_method, is_recurring, status)
select e.category, e.descr, e.vendor, round((e.amount * (0.92 + random() * 0.16))::numeric, 2),
       (date_trunc('month', current_date) - (g || ' months')::interval)::date + e.day, e.method, e.recurring, 'approved'
from generate_series(0, 11) g,
(values
 ('Salaries & Payroll',      'Team salaries',             null,               165000, 0,  'Bank transfer', true),
 ('Office Rent',             'Office rent',               'Civil Lines Realty', 35000, 4,  'Bank transfer', true),
 ('Software & Subscriptions','SaaS tools',                'Various',          18000, 6,  'Card',          true),
 ('Hosting & Domains',       'Servers & hosting',         'RunCloud / DigitalOcean', 9000, 7, 'Card',   true),
 ('Marketing & Ads',         'Meta & Google ads',         'Meta / Google',    25000, 12, 'Card',          false),
 ('Utilities & Internet',    'Electricity & internet',    'UPPCL / Airtel',   6500, 14, 'UPI',           true),
 ('Freelancers & Contractors','Freelance video editor',   'Freelancer',       15000, 20, 'UPI',           false)
) as e(category, descr, vendor, amount, day, method, recurring)
where (date_trunc('month', current_date) - (g || ' months')::interval)::date + e.day <= current_date;

insert into public.expenses (category, description, vendor, amount, spent_on, payment_method, status) values
 ('Equipment & Hardware', 'MacBook Pro for design team', 'Apple Store', 189000, current_date - 120, 'Card', 'approved'),
 ('Equipment & Hardware', 'Studio lights + softbox kit', 'Amazon',       28500, current_date - 75,  'Card', 'approved'),
 ('Travel',               'Client visit — Jaipur',       'IRCTC / Hotel', 14200, current_date - 9, 'UPI',  'pending'),
 ('Food & Team',          'Team lunch — project launch', 'Brewbay Cafe',  4800, current_date - 2,  'UPI',  'pending');

-- ---------- Subscriptions ----------
insert into public.subscriptions (name, vendor, category, cost, billing_cycle, next_renewal, seats, url) values
 ('Figma Professional', 'Figma',        'Design',       3600,  'monthly', current_date + 6,  3, 'https://figma.com'),
 ('Adobe Creative Cloud','Adobe',       'Design',       4900,  'monthly', current_date + 12, 2, 'https://adobe.com'),
 ('Elementor Pro Agency','Elementor',   'Development',  30000, 'yearly',  current_date + 95, 1, 'https://elementor.com'),
 ('ChatGPT Team',       'OpenAI',       'AI',           5000,  'monthly', current_date + 3,  2, 'https://chatgpt.com'),
 ('Claude Team',        'Anthropic',    'AI',           5000,  'monthly', current_date + 18, 2, 'https://claude.ai'),
 ('RunCloud Business',  'RunCloud',     'Hosting',      3800,  'monthly', current_date + 9,  1, 'https://runcloud.io'),
 ('Google Workspace',   'Google',       'Productivity', 1400,  'monthly', current_date + 21, 7, 'https://workspace.google.com'),
 ('Semrush Pro',        'Semrush',      'Marketing',    10500, 'monthly', current_date + 27, 1, 'https://semrush.com'),
 ('Canva Teams',        'Canva',        'Design',       11000, 'yearly',  current_date + 160, 5, 'https://canva.com');

-- =====================================================================
-- Clean up demo data (uncomment and run to remove everything above)
-- =====================================================================
-- truncate public.payments, public.invoice_items, public.invoices, public.expenses,
--          public.subscriptions, public.leads, public.tasks, public.time_entries,
--          public.project_members, public.credentials, public.projects, public.products,
--          public.clients, public.services cascade;
