import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 6, 2026">
      <p>
        This policy explains how FixTrack collects, uses and protects personal information, consistent with the Data Privacy Act of
        2012 (Republic Act No. 10173) and its implementing rules.
      </p>

      <h2>1. Who is responsible</h2>
      <p>
        For account and subscription data, FixTrack is the personal information controller. For the customer and repair records that
        a repair shop enters, the shop is the controller and FixTrack acts as its personal information processor.
      </p>

      <h2>2. What we collect</h2>
      <ul>
        <li>Account data: name, email address, hashed password, role and login activity.</li>
        <li>Business data: shop name, address, contact details, operating hours and logo.</li>
        <li>Repair data entered by shops: customer names and contact details, device details, issues, costs and payments.</li>
        <li>Subscription data: plan, payment reference numbers and payer details you submit for verification.</li>
        <li>Technical data: IP address and browser information for security, rate limiting and audit logs.</li>
      </ul>

      <h2>3. What we do not collect</h2>
      <p>We do not ask for or store device passwords or PINs, and we do not store payment card numbers.</p>

      <h2>4. How we use it</h2>
      <ul>
        <li>To provide the Service, including the public tracking page for each repair.</li>
        <li>To secure accounts, prevent abuse and keep an audit trail of administrative actions.</li>
        <li>To send service emails such as verification, password resets and repair status updates.</li>
      </ul>

      <h2>5. Public tracking pages</h2>
      <p>
        Tracking pages are reachable only through a long random link. They show device, status, costs, balance and customer-visible
        notes, and never show the customer&apos;s phone, email, IMEI or serial number, or internal notes.
      </p>

      <h2>6. Security</h2>
      <ul>
        <li>Each business&apos;s records are isolated with database row-level security.</li>
        <li>Passwords are hashed with scrypt; sessions use random tokens stored as hashes.</li>
        <li>Traffic is encrypted in transit with HTTPS.</li>
      </ul>

      <h2>7. Sharing</h2>
      <p>
        We do not sell personal information. We share it only with service providers needed to run the Service (for example hosting
        and email delivery), under obligations to protect it, or when required by law.
      </p>

      <h2>8. Retention</h2>
      <p>
        Records are kept while the business account is active. After an account is closed, data is deleted or anonymized within a
        reasonable period unless the law requires us to keep it.
      </p>

      <h2>9. Your rights</h2>
      <p>
        Data subjects may request access, correction, erasure or a copy of their data, and may object to processing. Customers of a
        repair shop should contact that shop first. Account holders can reach us through Help &amp; Support in the app.
      </p>

      <h2>10. Changes</h2>
      <p>We will announce material changes to this policy in the app.</p>
    </LegalPage>
  );
}
