/**
 * Every option list, label and colour used across the panel lives here,
 * so a new service category or expense type is a one-line change.
 */
import type { Tone } from "@/components/ui";

type Option<T extends string = string> = { value: T; label: string; tone?: Tone };

function labels<T extends string>(opts: readonly Option<T>[]) {
  return Object.fromEntries(opts.map((o) => [o.value, o.label])) as Record<T, string>;
}
function tones<T extends string>(opts: readonly Option<T>[]) {
  return Object.fromEntries(opts.map((o) => [o.value, o.tone ?? "zinc"])) as Record<T, Tone>;
}

/* ------------------------------ Team ------------------------------ */
export const ROLES = [
  { value: "founder", label: "Founder", tone: "violet" },
  { value: "co_founder", label: "Co-founder", tone: "violet" },
  { value: "admin", label: "Admin", tone: "blue" },
  { value: "manager", label: "Manager", tone: "green" },
  { value: "accountant", label: "Accountant", tone: "amber" },
  { value: "member", label: "Team member", tone: "zinc" },
] as const satisfies readonly Option[];
export type Role = (typeof ROLES)[number]["value"];
export const ROLE_LABEL = labels(ROLES);
export const ROLE_TONE = tones(ROLES);

export const DEPARTMENTS = [
  "Leadership",
  "Development",
  "Design",
  "SEO & Marketing",
  "Video & Photography",
  "Sales",
  "Operations",
  "Finance",
  "Support",
];

export const EMPLOYMENT_TYPES = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "contract", label: "Contract" },
  { value: "intern", label: "Intern" },
  { value: "freelancer", label: "Freelancer" },
] as const satisfies readonly Option[];
export const EMPLOYMENT_LABEL = labels(EMPLOYMENT_TYPES);

/* ------------------------------ Services ------------------------------ */
export const SERVICE_CATEGORIES = [
  "Website Development",
  "Shopify Store",
  "E-commerce",
  "AI Tools & Automation",
  "SEO",
  "Logo & Branding",
  "UI/UX Design",
  "Maintenance & Support",
  "Video Editing",
  "Product Photoshoot",
  "Social Media Marketing",
  "Paid Ads",
  "Other",
];

export const BILLING_TYPES = [
  { value: "one_time", label: "One-time" },
  { value: "monthly", label: "Monthly" },
  { value: "hourly", label: "Hourly" },
  { value: "per_unit", label: "Per unit" },
] as const satisfies readonly Option[];
export const BILLING_LABEL = labels(BILLING_TYPES);

/* ------------------------------ CRM ------------------------------ */
export const CLIENT_STATUSES = [
  { value: "onboarding", label: "Onboarding", tone: "blue" },
  { value: "active", label: "Active", tone: "green" },
  { value: "paused", label: "Paused", tone: "amber" },
  { value: "churned", label: "Churned", tone: "zinc" },
] as const satisfies readonly Option[];
export const CLIENT_STATUS_LABEL = labels(CLIENT_STATUSES);
export const CLIENT_STATUS_TONE = tones(CLIENT_STATUSES);

export const LEAD_STAGES = [
  { value: "new", label: "New", tone: "zinc" },
  { value: "contacted", label: "Contacted", tone: "blue" },
  { value: "qualified", label: "Qualified", tone: "blue" },
  { value: "proposal", label: "Proposal sent", tone: "violet" },
  { value: "negotiation", label: "Negotiation", tone: "amber" },
  { value: "won", label: "Won", tone: "green" },
  { value: "lost", label: "Lost", tone: "red" },
] as const satisfies readonly Option[];
export type LeadStage = (typeof LEAD_STAGES)[number]["value"];
export const LEAD_STAGE_LABEL = labels(LEAD_STAGES);
export const LEAD_STAGE_TONE = tones(LEAD_STAGES);
/** Default win probability per stage — used when the stage changes. */
export const STAGE_PROBABILITY: Record<LeadStage, number> = {
  new: 10,
  contacted: 20,
  qualified: 35,
  proposal: 50,
  negotiation: 75,
  won: 100,
  lost: 0,
};

export const LEAD_SOURCES = ["Website", "Referral", "Instagram", "LinkedIn", "Google Ads", "Meta Ads", "Upwork", "Fiverr", "Cold outreach", "Walk-in", "Other"];
export const INDUSTRIES = ["E-commerce", "Fashion", "Jewellery", "Food & Beverage", "Health", "Education", "Real Estate", "Hospitality", "SaaS", "Finance", "Handicrafts", "Other"];

/* ------------------------------ Projects & tasks ------------------------------ */
export const PROJECT_STATUSES = [
  { value: "planning", label: "Planning", tone: "zinc" },
  { value: "active", label: "In progress", tone: "blue" },
  { value: "on_hold", label: "On hold", tone: "amber" },
  { value: "review", label: "Client review", tone: "violet" },
  { value: "completed", label: "Completed", tone: "green" },
  { value: "cancelled", label: "Cancelled", tone: "red" },
] as const satisfies readonly Option[];
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]["value"];
export const PROJECT_STATUS_LABEL = labels(PROJECT_STATUSES);
export const PROJECT_STATUS_TONE = tones(PROJECT_STATUSES);

export const PROJECT_BILLING = [
  { value: "fixed", label: "Fixed price" },
  { value: "retainer", label: "Monthly retainer" },
  { value: "hourly", label: "Hourly" },
] as const satisfies readonly Option[];
export const PROJECT_BILLING_LABEL = labels(PROJECT_BILLING);

export const PRIORITIES = [
  { value: "low", label: "Low", tone: "zinc" },
  { value: "medium", label: "Medium", tone: "blue" },
  { value: "high", label: "High", tone: "amber" },
  { value: "urgent", label: "Urgent", tone: "red" },
] as const satisfies readonly Option[];
export type Priority = (typeof PRIORITIES)[number]["value"];
export const PRIORITY_LABEL = labels(PRIORITIES);
export const PRIORITY_TONE = tones(PRIORITIES);

export const TASK_STATUSES = [
  { value: "todo", label: "To do", tone: "zinc" },
  { value: "in_progress", label: "In progress", tone: "blue" },
  { value: "review", label: "In review", tone: "violet" },
  { value: "blocked", label: "Blocked", tone: "red" },
  { value: "done", label: "Done", tone: "green" },
] as const satisfies readonly Option[];
export type TaskStatus = (typeof TASK_STATUSES)[number]["value"];
export const TASK_STATUS_LABEL = labels(TASK_STATUSES);
export const TASK_STATUS_TONE = tones(TASK_STATUSES);

/* ------------------------------ Products ------------------------------ */
export const PRODUCT_TYPES = ["AI Tool", "SaaS", "Shopify App", "WordPress Plugin", "Template", "Chrome Extension", "Mobile App", "API", "Other"];
export const PRODUCT_STATUSES = [
  { value: "idea", label: "Idea", tone: "zinc" },
  { value: "building", label: "Building", tone: "blue" },
  { value: "beta", label: "Beta", tone: "violet" },
  { value: "live", label: "Live", tone: "green" },
  { value: "paused", label: "Paused", tone: "amber" },
  { value: "sunset", label: "Sunset", tone: "red" },
] as const satisfies readonly Option[];
export const PRODUCT_STATUS_LABEL = labels(PRODUCT_STATUSES);
export const PRODUCT_STATUS_TONE = tones(PRODUCT_STATUSES);
export const PRICING_MODELS = [
  { value: "free", label: "Free" },
  { value: "freemium", label: "Freemium" },
  { value: "one_time", label: "One-time purchase" },
  { value: "subscription", label: "Subscription" },
  { value: "usage", label: "Usage-based" },
] as const satisfies readonly Option[];
export const PRICING_MODEL_LABEL = labels(PRICING_MODELS);

/* ------------------------------ Money ------------------------------ */
export const INVOICE_STATUSES = [
  { value: "draft", label: "Draft", tone: "zinc" },
  { value: "sent", label: "Sent", tone: "blue" },
  { value: "partial", label: "Partly paid", tone: "violet" },
  { value: "paid", label: "Paid", tone: "green" },
  { value: "overdue", label: "Overdue", tone: "red" },
  { value: "void", label: "Void", tone: "zinc" },
] as const satisfies readonly Option[];
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]["value"];
export const INVOICE_STATUS_LABEL = labels(INVOICE_STATUSES);
export const INVOICE_STATUS_TONE = tones(INVOICE_STATUSES);

export const PAYMENT_METHODS = [
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "upi", label: "UPI" },
  { value: "card", label: "Card" },
  { value: "cash", label: "Cash" },
  { value: "cheque", label: "Cheque" },
  { value: "razorpay", label: "Razorpay" },
  { value: "stripe", label: "Stripe" },
  { value: "paypal", label: "PayPal" },
  { value: "other", label: "Other" },
] as const satisfies readonly Option[];
export const PAYMENT_METHOD_LABEL = labels(PAYMENT_METHODS);

export const PAYMENT_SOURCES = [
  { value: "invoice", label: "Client invoice" },
  { value: "product", label: "Product sales" },
  { value: "other", label: "Other income" },
] as const satisfies readonly Option[];
export const PAYMENT_SOURCE_LABEL = labels(PAYMENT_SOURCES);

export const EXPENSE_CATEGORIES = [
  "Salaries & Payroll",
  "Freelancers & Contractors",
  "Office Rent",
  "Software & Subscriptions",
  "Hosting & Domains",
  "Marketing & Ads",
  "Equipment & Hardware",
  "Utilities & Internet",
  "Travel",
  "Food & Team",
  "Legal & Accounting",
  "Taxes & Fees",
  "Training & Courses",
  "Miscellaneous",
];

export const EXPENSE_STATUSES = [
  { value: "pending", label: "Pending approval", tone: "amber" },
  { value: "approved", label: "Approved", tone: "green" },
  { value: "rejected", label: "Rejected", tone: "red" },
  { value: "reimbursed", label: "Reimbursed", tone: "blue" },
] as const satisfies readonly Option[];
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number]["value"];
export const EXPENSE_STATUS_LABEL = labels(EXPENSE_STATUSES);
export const EXPENSE_STATUS_TONE = tones(EXPENSE_STATUSES);
/** Statuses that count as real company spend. */
export const COUNTED_EXPENSE_STATUSES: ExpenseStatus[] = ["approved", "reimbursed"];

export const SUBSCRIPTION_CATEGORIES = ["Design", "Development", "AI", "Hosting", "Marketing", "Productivity", "Communication", "Finance", "Other"];
export const BILLING_CYCLES = [
  { value: "monthly", label: "Monthly", months: 1 },
  { value: "quarterly", label: "Quarterly", months: 3 },
  { value: "yearly", label: "Yearly", months: 12 },
] as const;
export const BILLING_CYCLE_LABEL = Object.fromEntries(BILLING_CYCLES.map((c) => [c.value, c.label])) as Record<string, string>;
export const CYCLE_MONTHS = Object.fromEntries(BILLING_CYCLES.map((c) => [c.value, c.months])) as Record<string, number>;
export const SUBSCRIPTION_STATUSES = [
  { value: "active", label: "Active", tone: "green" },
  { value: "paused", label: "Paused", tone: "amber" },
  { value: "cancelled", label: "Cancelled", tone: "zinc" },
] as const satisfies readonly Option[];
export const SUBSCRIPTION_STATUS_LABEL = labels(SUBSCRIPTION_STATUSES);
export const SUBSCRIPTION_STATUS_TONE = tones(SUBSCRIPTION_STATUSES);

/* ------------------------------ Vault ------------------------------ */
export const CREDENTIAL_KINDS = [
  "WP Admin",
  "Shopify Admin",
  "Hosting panel",
  "cPanel",
  "FTP / SFTP",
  "SSH",
  "Database",
  "Email",
  "Domain registrar",
  "Cloudflare",
  "Google / Analytics",
  "Social media",
  "API key",
  "Other",
];
export const SHARE_CHANNELS = ["Slack", "WhatsApp", "Email", "Google Chat", "Teams", "In person", "Phone", "Other"];
