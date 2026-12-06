import { z } from "zod";
import {
  BUSINESS_CATEGORIES,
  DEVICE_CATEGORIES,
  EXPENSE_CATEGORIES,
  PAYMENT_KINDS,
  PAYMENT_METHODS,
  PRIORITIES,
  REPAIR_STATUSES,
  ROLES,
} from "@/lib/constants";

/** FormData -> plain object with trimmed strings; checkboxes become "on". */
export function formObject(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    if (typeof v === "string") out[k] = v.trim();
  }
  return out;
}

const emptyToUndef = (v: unknown) => (v === "" || v === null ? undefined : v);

export const text = (max = 200, label = "This field") =>
  z.string({ required_error: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `Keep it under ${max} characters`);
export const optText = (max = 2000) => z.preprocess(emptyToUndef, z.string().trim().max(max, `Keep it under ${max} characters`).optional());
export const optEmail = z.preprocess(emptyToUndef, z.string().trim().toLowerCase().email("Enter a valid email").max(254).optional());
export const email = z.string().trim().toLowerCase().email("Enter a valid email").max(254);
export const phone = z
  .string()
  .trim()
  .min(7, "Enter a valid contact number")
  .max(20, "Enter a valid contact number")
  .regex(/^[0-9+()\-\s]+$/, "Use digits, spaces, + or - only");
export const optPhone = z.preprocess(emptyToUndef, phone.optional());
export const money = z.coerce
  .number({ invalid_type_error: "Enter an amount" })
  .finite()
  .min(0, "Must be zero or more")
  .max(9_999_999, "Amount is too large")
  .transform((n) => Math.round(n * 100) / 100);
export const optMoney = z.preprocess(emptyToUndef, money.optional());
export const positiveMoney = money.refine((n) => n > 0, "Must be more than zero");
export const optDate = z.preprocess(
  emptyToUndef,
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date").optional(),
);
export const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());
export const uuid = z.string().uuid("Invalid reference");
export const optUuid = z.preprocess(emptyToUndef, z.string().uuid().optional());

export const password = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128, "Use at most 128 characters")
  .refine((v) => /[A-Za-z]/.test(v) && /[0-9]/.test(v), "Use both letters and numbers");

export const registerSchema = z
  .object({
    full_name: text(120, "Your name"),
    email,
    password,
    confirm_password: z.string(),
    agree: checkbox.refine((v) => v, "Please accept the Terms and Privacy Policy"),
  })
  .refine((v) => v.password === v.confirm_password, { message: "Passwords do not match", path: ["confirm_password"] });

export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password").max(128) });

export const resetSchema = z
  .object({ token: z.string().min(10).max(200), password, confirm_password: z.string() })
  .refine((v) => v.password === v.confirm_password, { message: "Passwords do not match", path: ["confirm_password"] });

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/, "3–48 lowercase letters, numbers or dashes");

const RESERVED_SLUGS = new Set(["admin", "api", "app", "dashboard", "login", "register", "track", "shop", "demo", "www", "support", "fixtrack"]);

export const businessSchema = z.object({
  name: text(120, "Business name"),
  slug: slugSchema.refine((s) => !RESERVED_SLUGS.has(s), "That address is reserved"),
  owner_name: text(120, "Owner name"),
  address: text(300, "Business address"),
  contact_number: phone,
  email,
  category: z.enum(BUSINESS_CATEGORIES, { errorMap: () => ({ message: "Choose a category" }) }),
  operating_hours: text(200, "Operating hours"),
});

export const repairSchema = z.object({
  customer_id: optUuid,
  customer_name: optText(120),
  customer_phone: optPhone,
  customer_email: optEmail,
  device_category: z.enum(DEVICE_CATEGORIES, { errorMap: () => ({ message: "Choose a device category" }) }),
  device_brand: text(60, "Brand"),
  device_model: text(80, "Model"),
  serial_imei: optText(60),
  reported_issue: text(2000, "Reported issue"),
  physical_condition: optText(1000),
  accessories: optText(500),
  initial_diagnosis: optText(2000),
  technician_id: optUuid,
  estimated_cost: optMoney,
  final_cost: optMoney,
  deposit: optMoney,
  deposit_method: z.preprocess(emptyToUndef, z.enum(PAYMENT_METHODS).optional()),
  estimated_completion: optDate,
  warranty_days: z.preprocess(emptyToUndef, z.coerce.number().int().min(0).max(3650).optional()),
  priority: z.enum(PRIORITIES).default("normal"),
  internal_notes: optText(4000),
  customer_notes: optText(2000),
});

export const statusUpdateSchema = z.object({
  status: z.enum(REPAIR_STATUSES),
  note: optText(1000),
  customer_visible: checkbox,
});

export const noteSchema = z.object({ body: text(4000, "Note"), customer_visible: checkbox });

export const approvalSchema = z.object({ amount: positiveMoney, description: text(1000, "Description") });

export const paymentSchema = z.object({
  repair_order_id: uuid,
  kind: z.enum(PAYMENT_KINDS),
  method: z.enum(PAYMENT_METHODS),
  amount: positiveMoney,
  reference: optText(80),
  notes: optText(500),
});

export const customerSchema = z.object({
  full_name: text(120, "Name"),
  phone: optPhone,
  email: optEmail,
  address: optText(300),
  notes: optText(2000),
});

export const expenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  description: optText(300),
  amount: positiveMoney,
  spent_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date"),
});

export const memberSchema = z.object({
  full_name: text(120, "Name"),
  email,
  role: z.enum(ROLES).refine((r) => r !== "owner", "Choose staff or technician"),
  password,
});

export const settingsSchema = z.object({
  ticket_prefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,6}$/, "1–6 letters or numbers"),
  receipt_footer: optText(500),
  repair_terms: optText(3000),
  warranty_policy: optText(3000),
  default_warranty_days: z.coerce.number().int().min(0).max(3650),
  notify_email_on_status: checkbox,
  brand_color: z.preprocess(emptyToUndef, z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color like #22C55E").optional()),
});

export const changePasswordSchema = z
  .object({ current_password: z.string().min(1, "Enter your current password"), password, confirm_password: z.string() })
  .refine((v) => v.password === v.confirm_password, { message: "Passwords do not match", path: ["confirm_password"] });

export const subscriptionPaymentSchema = z.object({
  plan_code: z.enum(["starter", "professional", "business"]),
  billing_cycle: z.enum(["monthly", "annual"]),
  reference_number: z
    .string()
    .trim()
    .min(6, "Enter the GCash reference number")
    .max(40)
    .regex(/^[A-Za-z0-9-\s]+$/, "Letters and numbers only"),
  payer_name: text(120, "Account name"),
  payer_number: phone,
});

export const supportSchema = z.object({ subject: text(150, "Subject"), body: text(5000, "Message") });
