import Link from "next/link";
import type { ActionState } from "@/lib/action";
import { Field, Form, FormError, SubmitButton, TextArea } from "@/components/form";

export function CustomerForm({
  action,
  defaults = {},
  cancelHref,
  submitLabel,
  showThen,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  defaults?: Partial<{ full_name: string; phone: string | null; email: string | null; address: string | null; notes: string | null }>;
  cancelHref: string;
  submitLabel: string;
  showThen?: boolean;
}) {
  return (
    <Form action={action} className="card space-y-4 p-6">
      <FormError />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="full_name" label="Full name" defaultValue={defaults.full_name} required className="sm:col-span-2" />
        <Field name="phone" label="Contact number" inputMode="tel" placeholder="0917 123 4567" defaultValue={defaults.phone ?? ""} />
        <Field name="email" type="email" label="Email" defaultValue={defaults.email ?? ""} />
        <Field name="address" label="Address" defaultValue={defaults.address ?? ""} className="sm:col-span-2" />
        <TextArea name="notes" label="Notes" rows={3} hint="Internal only." defaultValue={defaults.notes ?? ""} className="sm:col-span-2" />
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
        <Link href={cancelHref} className="px-3 py-2 text-sm text-muted hover:text-fg">
          Cancel
        </Link>
        {showThen ? (
          <SubmitButton variant="outline" name="then" value="repair">
            Save & create repair
          </SubmitButton>
        ) : null}
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </Form>
  );
}
