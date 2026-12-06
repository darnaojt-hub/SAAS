import { db } from "@/lib/db";

export type Plan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price_monthly: number;
  price_annual: number;
  max_users: number;
  max_orders_per_month: number | null;
  features: string[];
};

export const FALLBACK_PLANS: Plan[] = [
  { id: "starter", code: "starter", name: "Starter", description: "For solo technicians getting organized.", price_monthly: 199, price_annual: 1990, max_users: 1, max_orders_per_month: 50, features: ["tracking_portal", "qr_tickets", "basic_dashboard"] },
  { id: "professional", code: "professional", name: "Professional", description: "For growing shops with a team.", price_monthly: 399, price_annual: 3990, max_users: 5, max_orders_per_month: null, features: ["tracking_portal", "qr_tickets", "basic_dashboard", "inventory", "finance", "warranty", "branding", "advanced_reports"] },
  { id: "business", code: "business", name: "Business", description: "For established shops and multiple branches.", price_monthly: 799, price_annual: 7990, max_users: 15, max_orders_per_month: null, features: ["tracking_portal", "qr_tickets", "basic_dashboard", "inventory", "finance", "warranty", "branding", "advanced_reports", "branches", "custom_templates", "advanced_analytics", "priority_support"] },
];

export async function getPlans(): Promise<Plan[]> {
  try {
    const rows = await db.q<Plan>(
      `select id, code, name, description, price_monthly, price_annual, max_users, max_orders_per_month, features
         from subscription_plans where is_active order by sort_order`,
    );
    return rows.length ? rows : FALLBACK_PLANS;
  } catch {
    return FALLBACK_PLANS;
  }
}

export async function getSystemSettings(): Promise<Record<string, string>> {
  try {
    const rows = await db.q<{ key: string; value: string }>(`select key, value from system_settings`);
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  } catch {
    return {};
  }
}

/** Feature rows for the pricing comparison. `available: false` = on the roadmap, not yet built. */
export const PLAN_FEATURE_ROWS: { key: string; label: string; available: boolean }[] = [
  { key: "tracking_portal", label: "Customer tracking portal", available: true },
  { key: "qr_tickets", label: "QR repair tickets & receipts", available: true },
  { key: "basic_dashboard", label: "Dashboard & payment tracking", available: true },
  { key: "finance", label: "Expenses & financial reports", available: true },
  { key: "branding", label: "Brand color & receipt customization", available: true },
  { key: "advanced_reports", label: "Sales & outstanding balance reports", available: true },
  { key: "warranty", label: "Warranty management", available: false },
  { key: "inventory", label: "Inventory management", available: false },
  { key: "branches", label: "Multiple branches", available: false },
  { key: "custom_templates", label: "Custom notification templates", available: false },
  { key: "advanced_analytics", label: "Advanced analytics", available: false },
  { key: "priority_support", label: "Priority support", available: true },
];
