import type {
  ExpenseStatus,
  InvoiceStatus,
  LeadStage,
  Priority,
  ProjectStatus,
  Role,
  TaskStatus,
} from "@/lib/constants";

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

export interface Member {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: Role;
  department: string | null;
  designation: string | null;
  employment_type: string;
  joined_on: string | null;
  status: "active" | "inactive";
  skills: string[];
  created_at: string;
}
export type MemberLite = Pick<Member, "id" | "full_name">;

export interface Compensation {
  member_id: string;
  monthly_salary: number;
  hourly_cost: number;
  notes: string | null;
}

export interface CompanySettings {
  name: string;
  legal_name: string | null;
  tagline: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  gstin: string | null;
  pan: string | null;
  currency: string;
  tax_rate: number;
  invoice_prefix: string;
  next_invoice_number: number;
  payment_terms_days: number;
  fy_start_month: number;
  monthly_revenue_target: number;
  monthly_expense_budget: number;
  bank_details: string | null;
  invoice_notes: string | null;
}

export interface Service {
  id: string;
  category: string;
  name: string;
  description: string | null;
  billing_type: "one_time" | "monthly" | "hourly" | "per_unit";
  price: number;
  unit: string | null;
  cost_estimate: number;
  delivery_days: number | null;
  features: string[];
  is_active: boolean;
  sort_order: number;
}

export interface Client {
  id: string;
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  industry: string | null;
  city: string | null;
  country: string | null;
  address: string | null;
  gstin: string | null;
  source: string | null;
  status: "onboarding" | "active" | "paused" | "churned";
  account_manager_id: string | null;
  tags: string[];
  notes: string | null;
  created_at: string;
}

export interface Lead {
  id: string;
  title: string;
  contact_name: string | null;
  company: string | null;
  email: string | null;
  phone: string | null;
  source: string | null;
  service_id: string | null;
  estimated_value: number;
  stage: LeadStage;
  probability: number;
  owner_id: string | null;
  next_follow_up: string | null;
  lost_reason: string | null;
  client_id: string | null;
  notes: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  name: string;
  client_id: string | null;
  service_id: string | null;
  status: ProjectStatus;
  billing_type: "fixed" | "retainer" | "hourly";
  budget: number;
  priority: Priority;
  start_date: string | null;
  due_date: string | null;
  completed_at: string | null;
  manager_id: string | null;
  progress: number;
  description: string | null;
  tags: string[];
  created_at: string;
}

export interface Task {
  id: string;
  project_id: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  assignee_id: string | null;
  due_date: string | null;
  estimated_minutes: number | null;
  completed_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface TimeEntry {
  id: string;
  member_id: string;
  project_id: string | null;
  task_id: string | null;
  work_date: string;
  minutes: number;
  billable: boolean;
  note: string | null;
  created_at: string;
}

export interface Product {
  id: string;
  name: string;
  type: string;
  status: "idea" | "building" | "beta" | "live" | "paused" | "sunset";
  tagline: string | null;
  description: string | null;
  url: string | null;
  repo_url: string | null;
  tech_stack: string[];
  pricing_model: "free" | "freemium" | "one_time" | "subscription" | "usage";
  price: number;
  active_users: number;
  mrr: number;
  owner_id: string | null;
  launched_on: string | null;
}

export interface Invoice {
  id: string;
  number: string;
  client_id: string;
  project_id: string | null;
  issue_date: string;
  due_date: string;
  status: "draft" | "sent" | "void";
  subtotal: number;
  discount: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  currency: string;
  notes: string | null;
  terms: string | null;
  created_at: string;
}
export interface InvoiceSummary extends Invoice {
  amount_paid: number;
  balance: number;
  payment_status: InvoiceStatus;
}

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  service_id: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
  sort_order: number;
}

export interface Payment {
  id: string;
  source: "invoice" | "product" | "other";
  invoice_id: string | null;
  client_id: string | null;
  product_id: string | null;
  amount: number;
  received_on: string;
  method: string;
  reference: string | null;
  notes: string | null;
  created_at: string;
}

export interface Expense {
  id: string;
  category: string;
  description: string;
  vendor: string | null;
  amount: number;
  spent_on: string;
  payment_method: string | null;
  project_id: string | null;
  is_billable: boolean;
  is_recurring: boolean;
  receipt_url: string | null;
  status: ExpenseStatus;
  submitted_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface Subscription {
  id: string;
  name: string;
  vendor: string | null;
  category: string;
  cost: number;
  billing_cycle: "monthly" | "quarterly" | "yearly";
  next_renewal: string | null;
  seats: number;
  owner_id: string | null;
  url: string | null;
  status: "active" | "paused" | "cancelled";
  notes: string | null;
}

export interface PayrollRow {
  id: string;
  member_id: string;
  period: string;
  base: number;
  bonus: number;
  deductions: number;
  net: number;
  status: "pending" | "paid";
  paid_on: string | null;
  expense_id: string | null;
  notes: string | null;
}

export interface Credential {
  id: string;
  client_id: string | null;
  project_id: string | null;
  label: string;
  kind: string;
  login_url: string | null;
  username: string | null;
  notes: string | null;
  last_rotated_at: string;
  created_at: string;
}

export interface CredentialShare {
  id: string;
  credential_id: string;
  shared_with: string;
  contact: string | null;
  channel: string | null;
  purpose: string | null;
  shared_by: string | null;
  shared_at: string;
  revoked_at: string | null;
}

export interface ActivityEntry {
  id: number;
  actor_id: string | null;
  entity_type: string;
  entity_id: string | null;
  action: string;
  summary: string;
  meta: Record<string, unknown>;
  created_at: string;
}
