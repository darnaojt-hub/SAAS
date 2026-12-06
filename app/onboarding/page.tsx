import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { logoutAction } from "@/actions/auth";
import { createBusinessAction } from "@/actions/onboarding";
import { LogoInput, SlugField, ThemeToggle } from "@/components/client";
import { Field, FieldError, Form, FormError, SelectField, SubmitButton } from "@/components/form";
import { Logo } from "@/components/logo";
import { BUSINESS_CATEGORIES } from "@/lib/constants";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/tenant";
import { baseUrl } from "@/lib/url";

export const metadata: Metadata = { title: "Set up your shop" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const user = await requireUser();
  const member = await db.one(`select 1 from business_members where user_id = $1`, [user.id]);
  if (member) redirect("/dashboard");
  const host = (await baseUrl()).replace(/^https?:\/\//, "");

  return (
    <div className="min-h-screen bg-bg">
      <header className="flex h-16 items-center justify-between border-b border-border px-5">
        <Logo />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <form action={logoutAction}>
            <button type="submit" className="text-[13px] text-muted hover:text-fg">
              Log out
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-5 py-10">
        <p className="text-[13px] font-medium text-accent">Step 1 of 1</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-fg">Tell us about your shop</h1>
        <p className="mt-1.5 text-sm text-muted">
          This appears on your repair tickets and customer tracking pages. You can change everything later in Settings.
        </p>

        <Form action={createBusinessAction} className="card mt-8 space-y-5 p-6">
          <FormError />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field name="name" label="Business name" placeholder="TechZone Repair Center" required className="sm:col-span-2" />
            <div className="sm:col-span-2">
              <label className="label">
                Workspace address <span className="text-danger">*</span>
              </label>
              <SlugField nameField="name" prefix={`${host}/shop/`} />
              <FieldError name="slug" />
            </div>
            <Field name="owner_name" label="Owner name" defaultValue={user.full_name} required />
            <Field name="contact_number" label="Contact number" placeholder="0917 123 4567" inputMode="tel" required />
            <Field name="email" type="email" label="Business email" defaultValue={user.email} required />
            <SelectField name="category" label="Business category" options={BUSINESS_CATEGORIES} placeholder="Choose one" required />
            <Field name="address" label="Business address" placeholder="Street, barangay, city, province" required className="sm:col-span-2" />
            <Field name="operating_hours" label="Operating hours" placeholder="Mon–Sat, 9:00 AM – 6:00 PM" required className="sm:col-span-2" />
            <div className="sm:col-span-2">
              <label className="label">Business logo</label>
              <LogoInput name="logo_data" />
              <FieldError name="logo_data" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-border pt-5">
            <p className="text-xs text-muted">Your 14-day free trial starts now.</p>
            <SubmitButton pendingText="Creating workspace…">Create my workspace</SubmitButton>
          </div>
        </Form>
      </main>
    </div>
  );
}
