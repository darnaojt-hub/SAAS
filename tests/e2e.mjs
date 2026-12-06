// End-to-end browser test. Run against a running app with a disposable database:
//   BASE=http://localhost:3000 DATABASE_URL=... ADMIN_SETUP_CODE=... node tests/e2e.mjs
// Requires `npm i playwright && npx playwright install chromium` and the app started with
// SUPER_ADMIN_EMAILS=owner-a@e2e.test.
import { createRequire } from "node:module";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const pg = require(process.env.PG_PATH ?? "pg");
const BASE = process.env.BASE ?? "http://localhost:3000";
const SETUP = process.env.ADMIN_SETUP_CODE ?? "";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

const results = [];
async function step(name, fn) {
  try {
    await fn();
    results.push([name, true]);
    console.log(`PASS ${name}`);
  } catch (err) {
    results.push([name, false]);
    console.log(`FAIL ${name} — ${String(err.message ?? err).split("\n")[0]}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
const formWith = (page, button) => page.locator("form", { has: page.getByRole("button", { name: button, exact: true }) });

const browser = await chromium.launch();
const ctxA = await browser.newContext();
const ctxB = await browser.newContext();
const ctxTech = await browser.newContext();
const ctxPublic = await browser.newContext();
const A = await ctxA.newPage();
const B = await ctxB.newPage();
const T = await ctxTech.newPage();
const P = await ctxPublic.newPage();
for (const p of [A, B, T, P]) p.setDefaultTimeout(15000);

async function register(page, name, email) {
  await page.goto(`${BASE}/register`);
  await page.fill("#f-full_name", name);
  await page.fill("#f-email", email);
  await page.fill("#f-password", "Secret123");
  await page.fill("#f-confirm_password", "Secret123");
  await page.check('input[name="agree"]');
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/onboarding");
}
async function onboard(page, shop, slug) {
  await page.fill("#f-name", shop);
  await page.fill('input[name="slug"]', slug);
  await page.fill("#f-contact_number", "0917 555 1234");
  await page.selectOption("#f-category", "Cellphone repair");
  await page.fill("#f-address", "Lipa City, Batangas");
  await page.fill("#f-operating_hours", "Mon–Sat 9–6");
  await page.getByRole("button", { name: "Create my workspace" }).click();
  await page.waitForURL("**/dashboard**");
}
async function newRepair(page, { customer, phone, brand, model, imei, issue, estimate, deposit, technician }) {
  await page.goto(`${BASE}/dashboard/repairs/new`);
  if (customer) {
    await page.fill("#f-customer_name", customer);
    await page.fill("#f-customer_phone", phone);
  }
  await page.fill("#f-device_brand", brand);
  await page.fill("#f-device_model", model);
  if (imei) await page.fill("#f-serial_imei", imei);
  await page.fill("#f-reported_issue", issue);
  if (estimate) await page.fill("#f-estimated_cost", String(estimate));
  if (deposit) await page.fill("#f-deposit", String(deposit));
  if (technician) await page.selectOption("#f-technician_id", { label: technician });
  await page.getByRole("button", { name: "Create repair order" }).click();
  await page.waitForURL(/\/dashboard\/repairs\/[0-9a-f-]{36}/);
  return page.url().match(/repairs\/([0-9a-f-]{36})/)[1];
}
const text = (page) => page.locator("main").innerText();

let repairA1, repairA2, customerA1, trackUrl;

await step("Owner A registers and onboards", async () => {
  await register(A, "Ana Owner", "owner-a@e2e.test");
  await onboard(A, "Alpha Gadget Fix", "alpha-gadget");
  assert((await text(A)).includes("Good day, Ana"), "dashboard greeting missing");
});

await step("Create repair with new customer, deposit and auto ticket number", async () => {
  repairA1 = await newRepair(A, { customer: "Carlo Cruz", phone: "0917 000 1111", brand: "Samsung", model: "Galaxy A54", imei: "356789012345678", issue: "Cracked screen", estimate: 2000, deposit: 500 });
  const t = await text(A);
  assert(/AGF-0000\d\d/.test(t), "ticket number not shown");
  assert(t.includes("₱1,500.00"), "balance should be ₱1,500.00");
  customerA1 = (await A.locator('a[href^="/dashboard/customers/"]').first().getAttribute("href")).split("/").pop();
});

await step("Returning customer is matched by phone (duplicate detection)", async () => {
  repairA2 = await newRepair(A, { customer: "Carlo C.", phone: "09170001111", brand: "Apple", model: "iPhone 12", issue: "Battery drains", estimate: 1800 });
  const n = (await db.query(`select count(*)::int n from customers where full_name like 'Carlo%' and business_id = (select id from businesses where slug = 'alpha-gadget')`)).rows[0].n;
  assert(n === 1, `expected 1 customer, found ${n}`);
});

await step("Status update is recorded in history", async () => {
  await A.goto(`${BASE}/dashboard/repairs/${repairA1}`);
  const f = formWith(A, "Update status");
  await f.locator('select[name="status"]').selectOption("in_progress");
  await f.locator('input[name="note"]').fill("Replacing the display now");
  await f.getByRole("button", { name: "Update status" }).click();
  await A.waitForFunction(() => document.body.innerText.includes("Replacing the display now"));
  const h = await db.query(`select to_status from repair_status_history where repair_order_id = $1 order by created_at`, [repairA1]);
  assert(h.rows.map((r) => r.to_status).join(",") === "received,in_progress", JSON.stringify(h.rows));
});

await step("Overpayment is rejected, exact balance payment clears it", async () => {
  const f = formWith(A, "Record payment");
  await f.locator('input[name="amount"]').fill("5000");
  await f.getByRole("button", { name: "Record payment" }).click();
  await A.waitForFunction(() => document.body.innerText.includes("more than the remaining balance"));
  await f.locator('input[name="amount"]').fill("1500");
  await f.getByRole("button", { name: "Record payment" }).click();
  await A.waitForFunction(() => /Remaining balance\s*₱0\.00/.test(document.body.innerText));
});

await step("Customer approves estimate on public tracking page (no login)", async () => {
  await A.goto(`${BASE}/dashboard/repairs/${repairA2}`);
  const f = formWith(A, "Request approval");
  await f.locator('input[name="amount"]').fill("2500");
  await f.locator('input[name="description"]').fill("Replace battery and charging flex");
  await f.getByRole("button", { name: "Request approval" }).click();
  await A.waitForFunction(() => document.body.innerText.includes("Waiting for customer"));
  trackUrl = await A.locator("p.font-mono", { hasText: "/track/" }).innerText();
  const token = trackUrl.split("/track/")[1];
  await P.goto(`${BASE}/track/${token}`);
  await P.waitForLoadState("networkidle");
  const before = await P.locator("main").innerText();
  assert(before.includes("Your approval is needed") && before.includes("₱2,500.00"), "approval card missing");
  assert(!before.includes("000 1111") && !before.includes("0001111") && !before.includes("Carlo"), "tracking page leaked customer details");
  await P.getByRole("button", { name: "Approve" }).click();
  await P.waitForFunction(() => document.body.innerText.includes("You approved the estimate"));
  const s = (await db.query(`select status, approval_status from repair_orders where id = $1`, [repairA2])).rows[0];
  assert(s.status === "in_progress" && s.approval_status === "approved", JSON.stringify(s));
});

await step("Tracking page never shows IMEI or internal notes", async () => {
  const token = (await db.query(`select tracking_token from repair_orders where id = $1`, [repairA1])).rows[0].tracking_token;
  await db.query(`update repair_orders set internal_notes = 'SECRET-INTERNAL' where id = $1`, [repairA1]);
  await P.goto(`${BASE}/track/${token}`);
  const t = await P.locator("body").innerText();
  assert(!t.includes("356789012345678") && !t.includes("SECRET-INTERNAL"), "leak on tracking page");
  assert(t.includes("Replacing the display now"), "customer-visible update missing");
});

await step("Printable tickets render (A4 and 58mm) with QR code", async () => {
  for (const size of ["a4", "58"]) {
    await A.goto(`${BASE}/print/repair/${repairA1}?size=${size}`);
    assert(await A.locator('img[alt="Tracking QR code"]').isVisible(), `QR missing on ${size}`);
    assert((await A.locator("body").innerText()).includes("Customer signature"), "signature area missing");
  }
});

await step("List search by phone, Kanban view and CSV export", async () => {
  await A.goto(`${BASE}/dashboard/repairs?q=0001111`);
  assert((await text(A)).includes("2 orders"), "phone search should find 2 orders");
  await A.goto(`${BASE}/dashboard/repairs?view=kanban`);
  assert((await text(A)).includes("Repair in Progress"), "kanban column missing");
  const res = await A.request.get(`${BASE}/api/export/repairs`);
  const body = await res.text();
  assert(res.headers()["content-type"].includes("text/csv") && body.includes("Galaxy A54"), "CSV export wrong");
});

await step("Dashboard statistics come from real records", async () => {
  await A.goto(`${BASE}/dashboard`);
  const t = await text(A);
  assert(/Today's revenue\s*₱2,000\.00/.test(t), "today's revenue should be ₱2,000.00");
  assert(/Outstanding balances\s*₱2,500\.00/.test(t), "outstanding should be ₱2,500.00");
});

// ---------------------------------------------------------------------------
await step("Owner B registers a separate shop", async () => {
  await register(B, "Ben Owner", "owner-b@e2e.test");
  await onboard(B, "Bravo Repair Hub", "bravo-hub");
});

await step("Shop B cannot open Shop A's repair, print, or customer pages", async () => {
  for (const path of [`/dashboard/repairs/${repairA1}`, `/print/repair/${repairA1}`, `/dashboard/customers/${customerA1}`, `/dashboard/repairs/${repairA1}/edit`]) {
    const r = await B.goto(`${BASE}${path}`);
    assert(r.status() === 404, `${path} returned ${r.status()}`);
  }
});

await step("Shop B's lists and exports contain none of Shop A's data", async () => {
  await B.goto(`${BASE}/dashboard/repairs`);
  assert(!(await text(B)).includes("Galaxy A54"), "A's repair visible in B list");
  const csv = await (await B.request.get(`${BASE}/api/export/repairs`)).text();
  assert(!csv.includes("Galaxy A54") && !csv.includes("Carlo"), "A's data in B export");
  const cust = await (await B.request.get(`${BASE}/api/export/customers`)).text();
  assert(!cust.includes("Carlo"), "A's customer in B export");
});

await step("Shop B cannot record a payment against Shop A's repair (forged form)", async () => {
  await newRepair(B, { customer: "Dina D", phone: "0918 222 3333", brand: "Xiaomi", model: "Redmi 12", issue: "No power", estimate: 900 });
  await B.goto(`${BASE}/dashboard/transactions/new`);
  await B.evaluate((id) => {
    const s = document.querySelector('select[name="repair_order_id"]');
    const o = document.createElement("option");
    o.value = id;
    o.text = "forged";
    s.appendChild(o);
    s.value = id;
  }, repairA1);
  await B.fill("#f-amount", "100");
  await B.getByRole("button", { name: "Record payment" }).click();
  await B.waitForFunction(() => document.body.innerText.includes("Repair order not found"));
  const n = (await db.query(`select count(*)::int n from payments where repair_order_id = $1 and amount = 100`, [repairA1])).rows[0].n;
  assert(n === 0, "forged payment was saved");
});

await step("'Save & create repair' opens a new repair for that customer", async () => {
  await B.goto(`${BASE}/dashboard/customers/new`);
  await B.waitForLoadState("networkidle");
  await B.fill("#f-full_name", "Gina G");
  await B.fill("#f-phone", "0918 666 7777");
  await B.getByRole("button", { name: "Save & create repair" }).click();
  await B.waitForURL(/\/dashboard\/repairs\/new\?customer=/);
  assert((await B.locator("main").innerText()).includes("Gina G"), "customer not preselected");
});

await step("Expired subscription blocks new records server-side", async () => {
  await B.goto(`${BASE}/dashboard/customers/new`);
  await B.fill("#f-full_name", "Late Customer");
  await B.fill("#f-phone", "0919 777 8888");
  await db.query(`update subscriptions set trial_ends_at = now() - interval '1 minute' where business_id = (select id from businesses where slug = 'bravo-hub')`);
  await B.getByRole("button", { name: "Save customer", exact: true }).click();
  await B.waitForFunction(() => document.body.innerText.includes("subscription has expired"));
  const n = (await db.query(`select count(*)::int n from customers where full_name = 'Late Customer'`)).rows[0].n;
  assert(n === 0, "customer created on expired plan");
  await B.goto(`${BASE}/dashboard/repairs`);
  assert((await B.locator("body").innerText()).includes("read-only"), "expired banner missing");
});

await step("Starter plan monthly order limit is enforced", async () => {
  await db.query(`update subscription_plans set max_orders_per_month = 2 where code = 'starter'`);
  await db.query(`update subscriptions set plan_id = (select id from subscription_plans where code = 'starter'), status = 'active',
                    current_period_end = now() + interval '30 days' where business_id = (select id from businesses where slug = 'bravo-hub')`);
  await newRepair(B, { customer: "Eli E", phone: "0918 444 5555", brand: "OPPO", model: "A78", issue: "Speaker", estimate: 500 });
  await B.goto(`${BASE}/dashboard/repairs/new`);
  assert((await text(B)).includes("Monthly limit reached"), "limit message missing");
  await db.query(`update subscription_plans set max_orders_per_month = 50 where code = 'starter'`);
});

await step("Starter plan allows only 1 user account", async () => {
  await B.goto(`${BASE}/dashboard/team`);
  assert((await text(B)).includes("reached the 1-user limit"), "user limit not enforced");
});

// ---------------------------------------------------------------------------
await step("Technician only sees repairs assigned to them", async () => {
  await A.goto(`${BASE}/dashboard/team`);
  const f = formWith(A, "Add member");
  await f.locator('input[name="full_name"]').fill("Toni Tech");
  await f.locator('input[name="email"]').fill("tech-a@e2e.test");
  await f.locator('select[name="role"]').selectOption("technician");
  await f.locator('input[name="password"]').fill("TechPass123");
  await f.getByRole("button", { name: "Add member" }).click();
  await A.waitForFunction(() => document.body.innerText.includes("tech-a@e2e.test"));
  const assigned = await newRepair(A, { customer: "Fe F", phone: "0920 111 2222", brand: "vivo", model: "Y36", issue: "Mic", estimate: 700, technician: "Toni Tech" });
  await T.goto(`${BASE}/login`);
  await T.fill("#f-email", "tech-a@e2e.test");
  await T.fill("#f-password", "TechPass123");
  await T.getByRole("button", { name: "Log in" }).click();
  await T.waitForURL("**/dashboard**");
  await T.goto(`${BASE}/dashboard/repairs`);
  const t = await text(T);
  assert(t.includes("vivo Y36") && !t.includes("Galaxy A54"), "technician list scope wrong");
  assert((await T.goto(`${BASE}/dashboard/repairs/${repairA1}`)).status() === 404, "tech opened unassigned repair");
  assert((await T.goto(`${BASE}/dashboard/repairs/${assigned}`)).status() === 200, "tech can't open assigned repair");
  const r = await T.request.get(`${BASE}/api/export/repairs`);
  assert(r.status() === 403, `tech export status ${r.status()}`);
  await T.goto(`${BASE}/dashboard/team`);
  assert(T.url().includes("denied=1") || !(await T.locator("body").innerText()).includes("Add team member"), "tech reached team page");
});

// ---------------------------------------------------------------------------
await step("Non-admin gets 404 on /admin; owner A claims admin with setup code", async () => {
  assert((await B.goto(`${BASE}/admin`)).status() === 404, "B reached /admin");
  await A.goto(`${BASE}/admin-setup`);
  await A.fill("#f-code", "wrong-code-123456789");
  await A.getByRole("button", { name: "Claim administrator access" }).click();
  await A.waitForFunction(() => document.body.innerText.includes("not valid"));
  await A.fill("#f-code", SETUP);
  await A.getByRole("button", { name: "Claim administrator access" }).click();
  await A.waitForURL("**/admin");
  assert((await text(A)).includes("Registered businesses"), "admin overview missing");
});

await step("GCash payment is only activated after admin approval", async () => {
  await A.goto(`${BASE}/admin/settings`);
  await A.fill("#f-gcash_number", "0917 999 0000");
  await A.fill("#f-gcash_name", "FixTrack PH");
  await A.getByRole("button", { name: "Save settings" }).click();
  await A.waitForFunction(() => document.body.innerText.includes("System settings saved"));
  await db.query(`update subscriptions set trial_ends_at = now() - interval '1 day', status = 'trialing', current_period_end = null where business_id = (select id from businesses where slug = 'bravo-hub')`);
  await B.goto(`${BASE}/dashboard/subscription`);
  await B.selectOption("#f-plan_code", "professional");
  await B.fill("#f-reference_number", "1012345678901");
  await B.fill("#f-payer_name", "Ben Owner");
  await B.fill("#f-payer_number", "0918 123 4567");
  await B.getByRole("button", { name: "Submit payment for verification" }).click();
  await B.waitForFunction(() => document.body.innerText.includes("Payment under review"));
  const before = (await db.query(`select status from subscriptions where business_id = (select id from businesses where slug = 'bravo-hub')`)).rows[0].status;
  assert(before === "trialing", "plan activated before verification");
  await A.goto(`${BASE}/admin/payments`);
  await A.waitForLoadState("networkidle");
  await A.getByRole("button", { name: "Approve", exact: true }).first().click();
  await A.waitForFunction(() => document.body.innerText.includes("Nothing to verify"));
  const s = (await db.query(`select s.status, p.code, s.current_period_end > now() + interval '25 days' as ok from subscriptions s join subscription_plans p on p.id = s.plan_id where s.business_id = (select id from businesses where slug = 'bravo-hub')`)).rows[0];
  assert(s.status === "active" && s.code === "professional" && s.ok, JSON.stringify(s));
});

await step("Suspended business is locked out", async () => {
  await db.query(`update businesses set status = 'suspended' where slug = 'bravo-hub'`);
  await B.goto(`${BASE}/dashboard`);
  assert(B.url().includes("/suspended"), `went to ${B.url()}`);
  await db.query(`update businesses set status = 'active' where slug = 'bravo-hub'`);
});

await step("Demo login works and shows sample workspace", async () => {
  const D = await (await browser.newContext()).newPage();
  await D.goto(`${BASE}/demo`);
  await D.waitForURL("**/dashboard**");
  assert((await D.locator("body").innerText()).includes("demo workspace"), "demo banner missing");
});

await step("Mobile viewport: navigation drawer opens", async () => {
  const M = await (await browser.newContext({ viewport: { width: 390, height: 844 }, storageState: await ctxA.storageState() })).newPage();
  await M.goto(`${BASE}/dashboard/repairs`);
  await M.getByRole("button", { name: "Open menu" }).click();
  assert(await M.getByRole("link", { name: "Customers" }).last().isVisible(), "drawer links not visible");
});

await browser.close();
await db.end();
const failed = results.filter((r) => !r[1]).length;
console.log(`\n${results.length - failed}/${results.length} end-to-end checks passed`);
process.exit(failed ? 1 : 0);
