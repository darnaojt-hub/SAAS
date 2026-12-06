"use client";

import { createContext, useContext, useEffect, useRef, useActionState, useTransition, type ReactNode, type InputHTMLAttributes, type TextareaHTMLAttributes, type SelectHTMLAttributes } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";
import type { ActionState } from "@/lib/action";
import { cn } from "@/lib/utils";
import { buttonClass, type ButtonSize, type ButtonVariant } from "@/components/ui";

type FormAction = (prev: ActionState, fd: FormData) => Promise<ActionState>;

const Ctx = createContext<ActionState>({ ok: false });
const NavCtx = createContext(false);

export function Form({
  action,
  children,
  className,
  resetOnSuccess = false,
  successToast = true,
  onSuccess,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  successToast?: boolean;
  onSuccess?: (s: ActionState) => void;
}) {
  const [state, formAction] = useActionState(action, { ok: false } as ActionState);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [navigating, startNav] = useTransition();

  useEffect(() => {
    if (!state.ts) return;
    if (state.ok && state.redirect && state.redirect.startsWith("/")) {
      const to = state.redirect;
      startNav(() => router.push(to));
      return;
    }
    if (state.ok) {
      if (state.message && successToast) toast.success(state.message);
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.(state);
    } else if (state.message) {
      toast.error(state.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ts]);

  return (
    <Ctx.Provider value={state}>
      <NavCtx.Provider value={navigating || Boolean(state.ok && state.redirect)}>
        <form ref={ref} action={formAction} className={className} noValidate>
          {children}
        </form>
      </NavCtx.Provider>
    </Ctx.Provider>
  );
}

export function useFormState() {
  return useContext(Ctx);
}

export function FieldError({ name }: { name: string }) {
  const s = useContext(Ctx);
  const msg = s.errors?.[name];
  return msg ? (
    <p className="mt-1 text-xs text-danger" role="alert">
      {msg}
    </p>
  ) : null;
}

export function FormError() {
  const s = useContext(Ctx);
  if (s.ok || !s.message) return null;
  return (
    <div className="rounded-lg border border-danger/25 bg-danger/10 px-3 py-2 text-[13px] text-danger" role="alert">
      {s.message}
    </div>
  );
}

export function FormSuccess() {
  const s = useContext(Ctx);
  if (!s.ok || !s.message) return null;
  return (
    <div className="rounded-lg border border-accent/25 bg-accent/10 px-3 py-2 text-[13px] text-accent" role="status">
      {s.message}
    </div>
  );
}

type Base = { label?: ReactNode; hint?: ReactNode; name: string; className?: string };

export function Field({ label, hint, name, className, ...props }: Base & InputHTMLAttributes<HTMLInputElement>) {
  const s = useContext(Ctx);
  const err = s.errors?.[name];
  const id = props.id ?? `f-${name}`;
  return (
    <div className={className}>
      {label ? (
        <label htmlFor={id} className="label">
          {label}
          {props.required ? <span className="text-danger"> *</span> : null}
        </label>
      ) : null}
      <input
        id={id}
        name={name}
        aria-invalid={err ? true : undefined}
        className={cn("field", err && "border-danger/60 focus:border-danger focus:ring-danger/20")}
        {...props}
      />
      {hint && !err ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      <FieldError name={name} />
    </div>
  );
}

export function TextArea({ label, hint, name, className, ...props }: Base & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const s = useContext(Ctx);
  const err = s.errors?.[name];
  const id = props.id ?? `f-${name}`;
  return (
    <div className={className}>
      {label ? (
        <label htmlFor={id} className="label">
          {label}
          {props.required ? <span className="text-danger"> *</span> : null}
        </label>
      ) : null}
      <textarea
        id={id}
        name={name}
        rows={props.rows ?? 3}
        aria-invalid={err ? true : undefined}
        className={cn("field resize-y", err && "border-danger/60")}
        {...props}
      />
      {hint && !err ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      <FieldError name={name} />
    </div>
  );
}

export function SelectField({
  label,
  hint,
  name,
  className,
  options,
  placeholder,
  ...props
}: Base &
  SelectHTMLAttributes<HTMLSelectElement> & {
    options: readonly (string | { value: string; label: string })[];
    placeholder?: string;
  }) {
  const s = useContext(Ctx);
  const err = s.errors?.[name];
  const id = props.id ?? `f-${name}`;
  return (
    <div className={className}>
      {label ? (
        <label htmlFor={id} className="label">
          {label}
          {props.required ? <span className="text-danger"> *</span> : null}
        </label>
      ) : null}
      <select id={id} name={name} aria-invalid={err ? true : undefined} className={cn("field pr-8", err && "border-danger/60")} {...props}>
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options.map((o) => {
          const v = typeof o === "string" ? o : o.value;
          const l = typeof o === "string" ? o : o.label;
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </select>
      {hint && !err ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      <FieldError name={name} />
    </div>
  );
}

export function Checkbox({ label, name, defaultChecked, hint }: { label: ReactNode; name: string; defaultChecked?: boolean; hint?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-fg">
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        className="mt-0.5 h-4 w-4 rounded border-border bg-card accent-[rgb(var(--accent))]"
      />
      <span>
        {label}
        {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

export function SubmitButton({
  children,
  pendingText,
  variant,
  size,
  className,
  name,
  value,
  disabled,
}: {
  children: ReactNode;
  pendingText?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  name?: string;
  value?: string;
  disabled?: boolean;
}) {
  const { pending: submitting } = useFormStatus();
  const navigating = useContext(NavCtx);
  const pending = submitting || navigating;
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending || disabled}
      aria-busy={pending}
      className={buttonClass(variant, size, className)}
      onClick={(e) => {
        // React's client-side form actions don't reliably include the clicked button's
        // name/value, so mirror it into a hidden field that is always submitted.
        const form = e.currentTarget.form;
        if (!name || !form) return;
        let field = form.querySelector<HTMLInputElement>(`input[type="hidden"][data-submitter="${name}"]`);
        if (!field) {
          field = document.createElement("input");
          field.type = "hidden";
          field.name = name;
          field.dataset.submitter = name;
          form.appendChild(field);
        }
        field.value = value ?? "";
      }}
    >
      {pending ? (
        <>
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
          {pendingText ?? "Saving…"}
        </>
      ) : (
        children
      )}
    </button>
  );
}

/** A one-button form for simple actions (archive, mark read…). */
export function ActionButton({
  action,
  children,
  fields,
  variant = "outline",
  size = "sm",
  confirm,
  className,
}: {
  action: FormAction;
  children: ReactNode;
  fields?: Record<string, string>;
  variant?: ButtonVariant;
  size?: ButtonSize;
  confirm?: string;
  className?: string;
}) {
  return (
    <Form action={action} className={cn("inline", className)}>
      {Object.entries(fields ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <ConfirmSubmit variant={variant} size={size} confirm={confirm}>
        {children}
      </ConfirmSubmit>
    </Form>
  );
}

function ConfirmSubmit({
  children,
  variant,
  size,
  confirm,
}: {
  children: ReactNode;
  variant: ButtonVariant;
  size: ButtonSize;
  confirm?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={buttonClass(variant, size)}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}
      {children}
    </button>
  );
}
