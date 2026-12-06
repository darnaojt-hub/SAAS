import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="December 6, 2026">
      <p>
        These Terms govern your use of FixTrack, a repair shop management service (the &quot;Service&quot;). By creating an account
        or using the Service you agree to these Terms. If you use the Service on behalf of a business, you confirm you are authorized
        to bind that business.
      </p>

      <h2>1. Accounts</h2>
      <ul>
        <li>You must provide accurate registration information and keep your password confidential.</li>
        <li>Shop owners are responsible for the staff accounts they create and the actions taken through them.</li>
        <li>You must be at least 18 years old to create an account.</li>
      </ul>

      <h2>2. Your data</h2>
      <p>
        You own the records you enter, including customer and repair information. You are the personal information controller for
        your customers&apos; data, and you are responsible for having a lawful basis to collect it. FixTrack processes that data on
        your behalf only to provide the Service, as described in our Privacy Policy.
      </p>

      <h2>3. Acceptable use</h2>
      <ul>
        <li>Do not use the Service for unlawful purposes, or to store data you have no right to process.</li>
        <li>Do not attempt to access another business&apos;s workspace or probe tracking links that are not yours.</li>
        <li>Do not store device passwords, PINs or payment card numbers in free-text fields.</li>
      </ul>

      <h2>4. Trials, subscriptions and payments</h2>
      <ul>
        <li>New businesses receive a 14-day free trial. No payment details are required to start.</li>
        <li>Paid plans are billed monthly or annually in Philippine Peso. Manual GCash payments are activated after verification.</li>
        <li>If a subscription lapses, existing records remain accessible, but creating new records is restricted until renewal.</li>
        <li>Fees already paid are non-refundable except where required by law.</li>
      </ul>

      <h2>5. Reports are operational summaries</h2>
      <p>
        Financial figures and reports in FixTrack are operational summaries to help you run your shop. They are not official
        accounting records or tax documents.
      </p>

      <h2>6. Availability</h2>
      <p>
        We aim to keep the Service available and your data backed up, but the Service is provided &quot;as is&quot; without warranties of
        uninterrupted availability. Planned maintenance will be announced in the app when possible.
      </p>

      <h2>7. Suspension and termination</h2>
      <p>
        We may suspend accounts that violate these Terms, put the Service at risk, or have unpaid balances. You may stop using the
        Service at any time and request a copy or deletion of your data through Help &amp; Support.
      </p>

      <h2>8. Limitation of liability</h2>
      <p>
        To the extent permitted by law, FixTrack is not liable for indirect or consequential losses, and our total liability is limited
        to the fees you paid in the three months before the claim.
      </p>

      <h2>9. Changes</h2>
      <p>We may update these Terms. Material changes will be announced in the app before they take effect.</p>

      <h2>10. Governing law</h2>
      <p>These Terms are governed by the laws of the Republic of the Philippines.</p>
    </LegalPage>
  );
}
