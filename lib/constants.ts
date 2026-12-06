export const REPAIR_STATUSES = [
  "received",
  "under_diagnosis",
  "awaiting_approval",
  "awaiting_parts",
  "in_progress",
  "quality_testing",
  "ready_for_pickup",
  "released",
  "cancelled",
  "unrepairable",
] as const;
export type RepairStatus = (typeof REPAIR_STATUSES)[number];

export const STATUS_LABEL: Record<RepairStatus, string> = {
  received: "Received",
  under_diagnosis: "Under Diagnosis",
  awaiting_approval: "Awaiting Approval",
  awaiting_parts: "Awaiting Parts",
  in_progress: "Repair in Progress",
  quality_testing: "Quality Testing",
  ready_for_pickup: "Ready for Pickup",
  released: "Released",
  cancelled: "Cancelled",
  unrepairable: "Unrepairable",
};

export type Tone = "neutral" | "info" | "accent" | "gold" | "warn" | "danger";

export const STATUS_TONE: Record<RepairStatus, Tone> = {
  received: "neutral",
  under_diagnosis: "info",
  awaiting_approval: "gold",
  awaiting_parts: "warn",
  in_progress: "info",
  quality_testing: "info",
  ready_for_pickup: "accent",
  released: "neutral",
  cancelled: "neutral",
  unrepairable: "danger",
};

export const PENDING_STATUSES: RepairStatus[] = ["received", "under_diagnosis", "awaiting_approval", "awaiting_parts"];
export const IN_PROGRESS_STATUSES: RepairStatus[] = ["in_progress", "quality_testing"];
export const CLOSED_STATUSES: RepairStatus[] = ["released", "cancelled", "unrepairable"];
export const OPEN_STATUSES: RepairStatus[] = REPAIR_STATUSES.filter((s) => !CLOSED_STATUSES.includes(s));
export const KANBAN_STATUSES: RepairStatus[] = [
  "received",
  "under_diagnosis",
  "awaiting_approval",
  "awaiting_parts",
  "in_progress",
  "quality_testing",
  "ready_for_pickup",
];

/** Customer-facing progress steps on the tracking page. */
export const TRACK_STEPS: { key: RepairStatus; label: string }[] = [
  { key: "received", label: "Received" },
  { key: "under_diagnosis", label: "Diagnosis" },
  { key: "in_progress", label: "Repair" },
  { key: "quality_testing", label: "Testing" },
  { key: "ready_for_pickup", label: "Ready" },
  { key: "released", label: "Released" },
];

export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABEL: Record<Priority, string> = { low: "Low", normal: "Normal", high: "High", urgent: "Urgent" };
export const PRIORITY_TONE: Record<Priority, Tone> = { low: "neutral", normal: "neutral", high: "warn", urgent: "danger" };

export const DEVICE_CATEGORIES = [
  "Smartphone",
  "Tablet",
  "Laptop",
  "Desktop",
  "Smartwatch",
  "Game console",
  "Printer",
  "Audio device",
  "Other",
] as const;

export const PAYMENT_METHODS = ["cash", "gcash", "maya", "bank_transfer", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Cash",
  gcash: "GCash",
  maya: "Maya",
  bank_transfer: "Bank Transfer",
  other: "Other",
};

export const PAYMENT_KINDS = ["deposit", "payment", "refund", "sale"] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];
export const PAYMENT_KIND_LABEL: Record<PaymentKind, string> = {
  deposit: "Deposit",
  payment: "Payment",
  refund: "Refund",
  sale: "Product sale",
};

export const BUSINESS_CATEGORIES = [
  "Cellphone repair",
  "Laptop & computer repair",
  "Cellphone & laptop repair",
  "General electronics repair",
  "Appliance repair",
  "Other",
] as const;

export const EXPENSE_CATEGORIES = ["Rent", "Utilities", "Internet", "Parts", "Supplies", "Salaries", "Marketing", "Transport", "Other"] as const;

export const ROLES = ["owner", "staff", "technician"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = { owner: "Owner", staff: "Front desk", technician: "Technician" };

export const TRIAL_DAYS = 14;
export const TRIAL_PLAN_CODE = "professional";
