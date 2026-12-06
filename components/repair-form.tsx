import Link from "next/link";
import type { ReactNode } from "react";
import type { ActionState } from "@/lib/action";
import { DEVICE_CATEGORIES, PAYMENT_METHODS, PAYMENT_METHOD_LABEL, PRIORITIES, PRIORITY_LABEL } from "@/lib/constants";
import { Field, Form, FormError, SelectField, SubmitButton, TextArea } from "@/components/form";
import { Alert, Card } from "@/components/ui";

export type RepairDefaults = Partial<{
  device_category: string;
  device_brand: string;
  device_model: string;
  serial_imei: string | null;
  reported_issue: string;
  physical_condition: string | null;
  accessories: string | null;
  initial_diagnosis: string | null;
  technician_id: string | null;
  priority: string;
  estimated_cost: number | null;
  final_cost: number | null;
  estimated_completion: string | null;
  warranty_days: number;
  internal_notes: string | null;
  customer_notes: string | null;
}>;

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-5">
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
        {description ? <p className="mt-0.5 text-[13px] text-muted">{description}</p> : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  );
}

export function RepairForm({
  action,
  mode,
  defaults = {},
  technicians,
  customer,
  defaultWarrantyDays,
  cancelHref,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  mode: "create" | "edit";
  defaults?: RepairDefaults;
  technicians: { id: string; full_name: string }[];
  customer?: { id: string; full_name: string; phone: string | null; email: string | null } | null;
  defaultWarrantyDays: number;
  cancelHref: string;
}) {
  const v = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
  return (
    <Form action={action} className="space-y-4">
      <FormError />
      {mode === "create" ? (
        <Section title="Customer" description={customer ? undefined : "Returning customers are matched automatically by contact number."}>
          {customer ? (
            <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-bg2 px-4 py-3 sm:col-span-2">
              <input type="hidden" name="customer_id" value={customer.id} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-fg">{customer.full_name}</p>
                <p className="truncate text-xs text-muted">{[customer.phone, customer.email].filter(Boolean).join(" · ") || "No contact details"}</p>
              </div>
              <Link href="/dashboard/repairs/new" className="text-[13px] text-muted hover:text-fg">
                Change
              </Link>
            </div>
          ) : (
            <>
              <Field name="customer_name" label="Customer name" required autoComplete="off" className="sm:col-span-2" />
              <Field name="customer_phone" label="Contact number" inputMode="tel" placeholder="0917 123 4567" autoComplete="off" />
              <Field name="customer_email" type="email" label="Email" hint="Optional — used for status updates." autoComplete="off" />
            </>
          )}
        </Section>
      ) : null}

      <Section title="Device">
        <SelectField
          name="device_category"
          label="Device category"
          options={DEVICE_CATEGORIES}
          defaultValue={defaults.device_category ?? "Smartphone"}
          required
        />
        <Field name="device_brand" label="Brand" placeholder="Samsung, Apple, Lenovo…" defaultValue={defaults.device_brand} required />
        <Field name="device_model" label="Model" placeholder="Galaxy A54" defaultValue={defaults.device_model} required />
        <Field name="serial_imei" label="Serial number or IMEI" hint="Internal only — never shown on the tracking page." defaultValue={defaults.serial_imei ?? ""} />
        <TextArea name="physical_condition" label="Physical condition" rows={2} placeholder="Scratches, dents, cracked back…" defaultValue={defaults.physical_condition ?? ""} />
        <TextArea name="accessories" label="Included accessories" rows={2} placeholder="Charger, case, SIM tray…" defaultValue={defaults.accessories ?? ""} />
        <div className="sm:col-span-2">
          <Alert tone="gold">Never record device passwords or PINs. Ask the customer to unlock the device in person when needed.</Alert>
        </div>
      </Section>

      <Section title="Problem">
        <TextArea name="reported_issue" label="Reported issue" rows={3} defaultValue={defaults.reported_issue} required className="sm:col-span-2" />
        <TextArea
          name="initial_diagnosis"
          label="Initial diagnosis"
          rows={2}
          hint={mode === "create" ? "Adding a diagnosis moves the repair to “Under Diagnosis”." : undefined}
          defaultValue={defaults.initial_diagnosis ?? ""}
          className="sm:col-span-2"
        />
      </Section>

      <Section title="Assignment & schedule">
        <SelectField
          name="technician_id"
          label="Assigned technician"
          options={technicians.map((t) => ({ value: t.id, label: t.full_name }))}
          placeholder="Unassigned"
          defaultValue={defaults.technician_id ?? ""}
        />
        <SelectField
          name="priority"
          label="Priority"
          options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))}
          defaultValue={defaults.priority ?? "normal"}
        />
        <Field name="estimated_completion" type="date" label="Estimated completion" defaultValue={defaults.estimated_completion ?? ""} />
        <Field
          name="warranty_days"
          type="number"
          min={0}
          max={3650}
          label="Warranty (days)"
          hint="Starts when the device is released."
          defaultValue={v(defaults.warranty_days ?? defaultWarrantyDays)}
        />
      </Section>

      <Section title="Costs" description="Amounts in Philippine Peso.">
        <Field name="estimated_cost" type="number" inputMode="decimal" step="0.01" min={0} label="Estimated repair cost" defaultValue={v(defaults.estimated_cost)} />
        <Field
          name="final_cost"
          type="number"
          inputMode="decimal"
          step="0.01"
          min={0}
          label="Final repair cost"
          hint="Leave blank until the repair is done."
          defaultValue={v(defaults.final_cost)}
        />
        {mode === "create" ? (
          <>
            <Field name="deposit" type="number" inputMode="decimal" step="0.01" min={0} label="Deposit received" placeholder="0.00" />
            <SelectField
              name="deposit_method"
              label="Deposit method"
              options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))}
              defaultValue="cash"
            />
          </>
        ) : null}
      </Section>

      <Section title="Notes">
        <TextArea name="internal_notes" label="Internal notes" rows={3} hint="Visible to your team only." defaultValue={defaults.internal_notes ?? ""} />
        <TextArea
          name="customer_notes"
          label="Customer-visible notes"
          rows={3}
          hint="Shown on the tracking page."
          defaultValue={defaults.customer_notes ?? ""}
        />
      </Section>

      <div className="flex items-center justify-end gap-2 pb-8">
        <Link href={cancelHref} className="h-9 rounded-lg px-4 py-2 text-sm text-muted hover:text-fg">
          Cancel
        </Link>
        <SubmitButton pendingText={mode === "create" ? "Creating…" : "Saving…"}>{mode === "create" ? "Create repair order" : "Save changes"}</SubmitButton>
      </div>
    </Form>
  );
}
