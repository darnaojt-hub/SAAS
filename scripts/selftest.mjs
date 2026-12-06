// Database self-test: verifies tenant isolation (row-level security), money
// calculations and ticket numbering against the real database. Everything runs
// inside one transaction that is rolled back, so no data is left behind.
// Run: SELF_TEST=true npm run db:migrate   (or: node scripts/selftest.mjs)
import pg from "pg";

const PAID_LATERAL = `left join lateral (
  select coalesce(sum(case when p.kind = 'refund' then -p.amount else p.amount end), 0)::numeric as paid
    from payments p where p.repair_order_id = r.id
) pay on true`;
const DUE_EXPR = `(case when r.status in ('cancelled','unrepairable') then coalesce(r.final_cost, 0) else coalesce(r.final_cost, r.estimated_cost, 0) end)`;

export async function selfTest(client) {
  const results = [];
  const check = (name, ok, detail = "") => {
    results.push({ name, ok });
    console.log(`[selftest] ${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  };
  const expectError = async (name, sql, params, code) => {
    await client.query("savepoint sp");
    try {
      await client.query(sql, params);
      check(name, false, "query unexpectedly succeeded");
    } catch (err) {
      check(name, !code || err.code === code, `${err.code} ${err.message}`);
    }
    await client.query("rollback to savepoint sp");
  };

  await client.query("begin");
  try {
    const mkUser = async (email) =>
      (await client.query(`insert into users (email, password_hash, full_name) values ($1, 'x', 'Self Test') returning id`, [email])).rows[0].id;
    const mkBiz = async (slug, owner) => {
      const id = (await client.query(
        `insert into businesses (name, slug, owner_id, owner_name) values ($1, $1, $2, 'Owner') returning id`, [slug, owner])).rows[0].id;
      await client.query(`insert into business_settings (business_id, ticket_prefix) values ($1, 'ST')`, [id]);
      await client.query(`insert into business_members (business_id, user_id, role) values ($1, $2, 'owner')`, [id, owner]);
      return id;
    };
    const ua = await mkUser("selftest-a@fixtrack.invalid");
    const ub = await mkUser("selftest-b@fixtrack.invalid");
    const A = await mkBiz("selftest-shop-a", ua);
    const B = await mkBiz("selftest-shop-b", ub);
    const ca = (await client.query(`insert into customers (business_id, full_name, phone) values ($1, 'Alice A', '0917') returning id`, [A])).rows[0].id;
    const cb = (await client.query(`insert into customers (business_id, full_name, phone) values ($1, 'Bob B', '0918') returning id`, [B])).rows[0].id;
    const rb = (await client.query(
      `insert into repair_orders (business_id, customer_id, ticket_number, tracking_token, device_category, device_brand, device_model, reported_issue)
       values ($1, $2, 'ST-B-1', 'selftestbtoken01', 'Smartphone', 'X', 'Y', 'Z') returning id`, [B, cb])).rows[0].id;

    // ---- Tenant isolation as the restricted application role -----------------
    await client.query("savepoint tenant");
    await client.query("set local role fixtrack_app");
    await client.query("select set_config('app.business_id', $1, true)", [A]);

    const seen = (await client.query(`select business_id from customers`)).rows;
    check("RLS: customers only shows own business", seen.length >= 1 && seen.every((r) => r.business_id === A), `${seen.length} rows`);
    const peek = (await client.query(`select count(*)::int as n from customers where id = $1`, [cb])).rows[0].n;
    check("RLS: other business's customer is invisible by id", peek === 0);
    const orders = (await client.query(`select count(*)::int as n from repair_orders where id = $1`, [rb])).rows[0].n;
    check("RLS: other business's repair order is invisible", orders === 0);
    const upd = await client.query(`update customers set full_name = 'hacked' where id = $1`, [cb]);
    check("RLS: cannot update another business's customer", upd.rowCount === 0);
    await expectError("RLS: cannot insert rows for another business", `insert into customers (business_id, full_name) values ($1, 'x')`, [B], "42501");
    await expectError("Grants: cannot change own subscription", `update subscriptions set status = 'active' where business_id = $1`, [A], "42501");
    await expectError("Grants: cannot unsuspend own business", `update businesses set status = 'active' where id = $1`, [A], "42501");
    await expectError("Grants: cannot read password hashes", `select password_hash from users`, [], "42501");
    const users = (await client.query(`select id from users`)).rows.map((r) => r.id);
    check("RLS: users limited to own team", users.length === 1 && users[0] === ua, `${users.length} visible`);
    const biz = (await client.query(`select id from businesses`)).rows;
    check("RLS: businesses limited to own row", biz.length === 1 && biz[0].id === A);
    await client.query("select set_config('app.business_id', '', true)");
    const none = (await client.query(`select count(*)::int as n from customers`)).rows[0].n;
    check("RLS: no business context sees nothing", none === 0);
    await client.query("rollback to savepoint tenant");

    // ---- Money math -----------------------------------------------------------
    const ra = (await client.query(
      `insert into repair_orders (business_id, customer_id, ticket_number, tracking_token, device_category, device_brand, device_model, reported_issue, estimated_cost)
       values ($1, $2, 'ST-A-1', 'selftestatoken01', 'Laptop', 'X', 'Y', 'Z', 1000) returning id`, [A, ca])).rows[0].id;
    for (const [kind, amount] of [["deposit", 300], ["payment", 200], ["refund", 100]]) {
      await client.query(`insert into payments (business_id, repair_order_id, customer_id, kind, method, amount) values ($1, $2, $3, $4, 'cash', $5)`, [A, ra, ca, kind, amount]);
    }
    const bal = async () =>
      (await client.query(`select ${DUE_EXPR}::float8 as due, pay.paid::float8 as paid, greatest(${DUE_EXPR} - pay.paid, 0)::float8 as balance
                             from repair_orders r ${PAID_LATERAL} where r.id = $1`, [ra])).rows[0];
    let m = await bal();
    check("Money: deposit + payment − refund", m.paid === 400 && m.balance === 600, JSON.stringify(m));
    await client.query(`update repair_orders set final_cost = 1250 where id = $1`, [ra]);
    m = await bal();
    check("Money: final cost overrides estimate", m.due === 1250 && m.balance === 850, JSON.stringify(m));
    await client.query(`update repair_orders set status = 'cancelled', final_cost = null where id = $1`, [ra]);
    m = await bal();
    check("Money: cancelled repair owes nothing", m.due === 0 && m.balance === 0, JSON.stringify(m));
    await expectError("Constraint: payments must be positive", `insert into payments (business_id, repair_order_id, kind, method, amount) values ($1, $2, 'payment', 'cash', -5)`, [A, ra], "23514");
    await expectError("Constraint: repair cannot point to another shop's customer",
      `insert into repair_orders (business_id, customer_id, ticket_number, tracking_token, device_category, device_brand, device_model, reported_issue)
       values ($1, $2, 'ST-A-X', 'selftestxtoken01', 'Laptop', 'X', 'Y', 'Z')`, [A, cb], "23503");

    // ---- Ticket numbering -------------------------------------------------------
    const t1 = (await client.query(`update business_settings set ticket_seq = ticket_seq + 1 where business_id = $1 returning ticket_seq`, [A])).rows[0].ticket_seq;
    const t2 = (await client.query(`update business_settings set ticket_seq = ticket_seq + 1 where business_id = $1 returning ticket_seq`, [A])).rows[0].ticket_seq;
    check("Tickets: sequence increments per business", t2 === t1 + 1);

    // ---- Subscription state -------------------------------------------------------
    const plan = (await client.query(`select id from subscription_plans where code = 'starter'`)).rows[0].id;
    await client.query(`insert into subscriptions (business_id, plan_id, status, trial_ends_at) values ($1, $2, 'trialing', now() - interval '1 day')`, [A, plan]);
    const eff = (await client.query(
      `select case when status = 'trialing' and trial_ends_at > now() then 'trialing'
                   when status = 'active' and current_period_end > now() then 'active' else 'expired' end as eff
         from subscriptions where business_id = $1`, [A])).rows[0].eff;
    check("Subscriptions: lapsed trial is treated as expired", eff === "expired");
    await expectError("Constraint: duplicate GCash reference rejected",
      `insert into subscription_payments (business_id, plan_id, billing_cycle, amount, method, reference_number)
       values ($1, $3, 'monthly', 199, 'gcash', 'REF123456'), ($2, $3, 'monthly', 199, 'gcash', 'ref123456')`, [A, B, plan], "23505");
  } finally {
    await client.query("rollback");
  }

  const demo = await client.query(
    `select r.tracking_token from repair_orders r join businesses b on b.id = r.business_id
      where b.is_demo and r.status = 'awaiting_approval' limit 1`);
  if (demo.rows[0]) console.log(`[selftest] demo tracking page: /track/${demo.rows[0].tracking_token}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`[selftest] ${results.length - failed}/${results.length} checks passed`);
  return failed === 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, options: "-c timezone=Asia/Manila" });
  await client.connect();
  const ok = await selfTest(client);
  await client.end();
  process.exit(ok ? 0 : 1);
}
