// Resets the isolated demonstration workspace ("Demo Repair Shop", slug "demo").
// All records here are sample data and belong only to the demo business.
import crypto from "node:crypto";

const DOMAIN = "demo.fixtrack.invalid";
const DAY = 24 * 60 * 60 * 1000;

function token(len = 12) {
  const alphabet = "abcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

function unusablePasswordHash() {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(crypto.randomBytes(32).toString("hex"), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString("base64")}$${key.toString("base64")}`;
}

// Small deterministic PRNG so the demo looks the same after each reset.
function prng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const CUSTOMERS = [
  ["Juan Dela Cruz", "0917 111 2201"],
  ["Maria Santos", "0918 222 3302"],
  ["Jose Ramirez", "0919 333 4403"],
  ["Ana Villanueva", "0920 444 5504"],
  ["Mark Bautista", "0921 555 6605"],
  ["Kristine Aquino", "0922 666 7706"],
  ["Rafael Garcia", "0923 777 8807"],
  ["Liza Mercado", "0927 888 9908"],
  ["Carlo Navarro", "0928 999 1109"],
  ["Patricia Lim", "0929 121 3410"],
  ["Miguel Torres", "0935 232 4511"],
  ["Angelica Cruz", "0936 343 5612"],
  ["Noel Fernandez", "0945 454 6713"],
  ["Bea Domingo", "0946 565 7814"],
];

const DEVICES = [
  ["Smartphone", "Samsung", "Galaxy A54"],
  ["Smartphone", "Apple", "iPhone 13"],
  ["Smartphone", "Xiaomi", "Redmi Note 12"],
  ["Smartphone", "OPPO", "A78"],
  ["Smartphone", "vivo", "Y36"],
  ["Smartphone", "realme", "11 Pro"],
  ["Laptop", "Lenovo", "IdeaPad Slim 3"],
  ["Laptop", "Acer", "Aspire 5"],
  ["Laptop", "ASUS", "VivoBook 15"],
  ["Desktop", "Custom", "Ryzen 5 build"],
  ["Tablet", "Apple", "iPad (9th gen)"],
  ["Smartphone", "Infinix", "Hot 30"],
];

const ISSUES = [
  ["Cracked screen, touch still works", "Replace display assembly"],
  ["Battery drains within 3 hours", "Battery health 61%, replace battery"],
  ["Not charging", "Charging port corroded"],
  ["No power after drop", "Board inspection needed"],
  ["Water damage, no display", "Ultrasonic cleaning, check backlight"],
  ["Keyboard keys not responding", "Replace keyboard"],
  ["Overheating and very slow", "Repaste CPU, clean fans, SSD upgrade"],
  ["No sound from speaker", "Loudspeaker module faulty"],
  ["Stuck on logo (boot loop)", "Reflash firmware"],
  ["Back camera blurry", "Camera lens cracked"],
];

const STATUS_PLAN = [
  ["received", 3], ["under_diagnosis", 3], ["awaiting_approval", 2], ["awaiting_parts", 2],
  ["in_progress", 4], ["quality_testing", 2], ["ready_for_pickup", 4], ["released", 9],
  ["cancelled", 1], ["unrepairable", 1],
];

const FLOW = ["received", "under_diagnosis", "in_progress", "quality_testing", "ready_for_pickup", "released"];

function chainFor(status) {
  switch (status) {
    case "received": return ["received"];
    case "under_diagnosis": return ["received", "under_diagnosis"];
    case "awaiting_approval": return ["received", "under_diagnosis", "awaiting_approval"];
    case "awaiting_parts": return ["received", "under_diagnosis", "awaiting_parts"];
    case "cancelled": return ["received", "under_diagnosis", "cancelled"];
    case "unrepairable": return ["received", "under_diagnosis", "unrepairable"];
    default: return FLOW.slice(0, FLOW.indexOf(status) + 1);
  }
}

export async function seedDemo(client) {
  const rand = prng(20261206);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  await client.query("begin");
  try {
    await client.query("delete from businesses where is_demo = true");
    await client.query("delete from users where email like $1", [`%@${DOMAIN}`]);

    const mkUser = async (name, local) => {
      const { rows } = await client.query(
        `insert into users (email, password_hash, full_name, email_verified_at) values ($1, $2, $3, now()) returning id`,
        [`${local}@${DOMAIN}`, unusablePasswordHash(), name],
      );
      return rows[0].id;
    };
    const ownerId = await mkUser("Demo Owner", "owner");
    const tech1 = await mkUser("Paolo Reyes", "paolo");
    const tech2 = await mkUser("Jessa Mendoza", "jessa");
    const staff = await mkUser("Front Desk", "frontdesk");

    const { rows: biz } = await client.query(
      `insert into businesses (name, slug, owner_id, owner_name, address, contact_number, email, category, operating_hours, brand_color, is_demo)
       values ('Demo Repair Shop', 'demo', $1, 'Demo Owner', 'Lipa City, Batangas', '0900 000 0000', $2,
               'Cellphone & laptop repair', 'Mon–Sat, 9:00 AM – 6:00 PM', '#22C55E', true) returning id`,
      [ownerId, `shop@${DOMAIN}`],
    );
    const businessId = biz[0].id;

    await client.query(
      `insert into business_settings (business_id, ticket_prefix, receipt_footer, repair_terms, warranty_policy, default_warranty_days)
       values ($1, 'DEMO', 'Thank you for trusting our shop!',
        'Devices unclaimed 60 days after the ready-for-pickup notice may be disposed of. The shop is not responsible for data loss; please back up your files.',
        'Warranty covers the replaced part and workmanship only. Physical and water damage void the warranty.', 30)`,
      [businessId],
    );

    for (const [uid, role] of [[ownerId, "owner"], [tech1, "technician"], [tech2, "technician"], [staff, "staff"]]) {
      await client.query(`insert into business_members (business_id, user_id, role) values ($1, $2, $3)`, [businessId, uid, role]);
    }

    const { rows: plan } = await client.query(`select id from subscription_plans where code = 'professional'`);
    await client.query(
      `insert into subscriptions (business_id, plan_id, status, billing_cycle, current_period_start, current_period_end)
       values ($1, $2, 'active', 'annual', now(), now() + interval '365 days')`,
      [businessId, plan[0].id],
    );

    const customerIds = [];
    for (const [name, phone] of CUSTOMERS) {
      const email = rand() > 0.5 ? `${name.split(" ")[0].toLowerCase()}@${DOMAIN}` : null;
      const { rows } = await client.query(
        `insert into customers (business_id, full_name, phone, email, created_at) values ($1, $2, $3, $4, now() - ($5 || ' days')::interval) returning id`,
        [businessId, name, phone, email, String(40 + Math.floor(rand() * 20))],
      );
      customerIds.push(rows[0].id);
    }

    const statuses = STATUS_PLAN.flatMap(([s, n]) => Array.from({ length: n }, () => s));
    const now = Date.now();
    let seq = 0;

    for (const status of statuses) {
      seq += 1;
      const [category, brand, model] = pick(DEVICES);
      const [issue, diagnosis] = pick(ISSUES);
      const customerId = pick(customerIds);
      const technician = rand() > 0.5 ? tech1 : tech2;
      const doneish = ["ready_for_pickup", "released"].includes(status);
      const ageDays = status === "released" ? 6 + Math.floor(rand() * 40)
        : status === "received" ? Math.floor(rand() * 2)
        : 1 + Math.floor(rand() * 10);
      const receivedAt = new Date(now - ageDays * DAY - Math.floor(rand() * 8) * 3600 * 1000);
      const estimated = Math.round((350 + rand() * 6000) / 50) * 50;
      const finalCost = doneish || status === "quality_testing" ? estimated + (rand() > 0.7 ? 200 : 0) : null;
      const chain = chainFor(status);
      const span = Math.max(now - receivedAt.getTime(), 3600 * 1000);
      const stepTimes = chain.map((_, i) => new Date(receivedAt.getTime() + (span * i) / Math.max(chain.length, 1)));
      const completedAt = doneish ? stepTimes[chain.indexOf("ready_for_pickup")] : null;
      const releasedAt = status === "released" ? stepTimes[stepTimes.length - 1] : null;
      const estCompletion = new Date(receivedAt.getTime() + (2 + Math.floor(rand() * 5)) * DAY);
      const overdueTweak = status === "awaiting_parts" ? new Date(now - 2 * DAY) : estCompletion;
      const priority = rand() > 0.85 ? "urgent" : rand() > 0.6 ? "high" : "normal";
      const ticket = `DEMO-${String(seq).padStart(6, "0")}`;

      const { rows } = await client.query(
        `insert into repair_orders (business_id, customer_id, ticket_number, tracking_token, device_category, device_brand, device_model,
           serial_imei, reported_issue, physical_condition, accessories, initial_diagnosis, technician_id, status, priority,
           estimated_cost, final_cost, estimated_completion, received_at, completed_at, released_at, warranty_days,
           approval_status, created_by, created_at, customer_notes)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$19,$25)
         returning id`,
        [
          businessId, customerId, ticket, token(), category, brand, model,
          category === "Smartphone" ? `35${Math.floor(1e12 + rand() * 9e12)}` : `SN${Math.floor(1e7 + rand() * 9e7)}`,
          issue, rand() > 0.5 ? "Minor scratches on the back" : "Good overall condition",
          category === "Laptop" ? "Charger" : rand() > 0.5 ? "Phone case" : "None",
          status === "received" ? null : diagnosis, status === "received" ? null : technician, status, priority,
          estimated, finalCost, overdueTweak.toISOString().slice(0, 10), receivedAt, completedAt, releasedAt,
          doneish ? 30 : 0, status === "awaiting_approval" ? "pending" : ["received", "under_diagnosis"].includes(status) ? "not_required" : "approved",
          staff, status === "in_progress" ? "Parts installed, now testing functions." : null,
        ],
      );
      const orderId = rows[0].id;

      let prev = null;
      for (let i = 0; i < chain.length; i++) {
        await client.query(
          `insert into repair_status_history (business_id, repair_order_id, from_status, to_status, note, changed_by, created_at)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [businessId, orderId, prev, chain[i], i === 0 ? "Device received at the counter" : null, i === 0 ? staff : technician, stepTimes[i]],
        );
        prev = chain[i];
      }

      if (status === "awaiting_approval") {
        await client.query(
          `insert into repair_approvals (business_id, repair_order_id, amount, description, requested_by, requested_at)
           values ($1, $2, $3, $4, $5, now() - interval '3 hours')`,
          [businessId, orderId, estimated, diagnosis, technician],
        );
      }

      // Deposits for most active jobs; full payment on release.
      if (!["received", "cancelled", "unrepairable"].includes(status) && rand() > 0.35) {
        const deposit = Math.min(estimated, Math.round(estimated * 0.3 / 50) * 50 || 100);
        await client.query(
          `insert into payments (business_id, repair_order_id, customer_id, kind, method, amount, received_by, paid_at)
           values ($1, $2, $3, 'deposit', $4, $5, $6, $7)`,
          [businessId, orderId, customerId, pick(["cash", "gcash", "gcash", "maya"]), deposit, staff, receivedAt],
        );
      }
      if (status === "released") {
        const { rows: paid } = await client.query(
          `select coalesce(sum(amount), 0)::float8 as paid from payments where repair_order_id = $1`, [orderId]);
        const rest = (finalCost ?? estimated) - paid[0].paid;
        if (rest > 0) {
          await client.query(
            `insert into payments (business_id, repair_order_id, customer_id, kind, method, amount, received_by, paid_at)
             values ($1, $2, $3, 'payment', $4, $5, $6, $7)`,
            [businessId, orderId, customerId, pick(["cash", "gcash", "bank_transfer"]), rest, staff, releasedAt],
          );
        }
      }
    }

    await client.query(`update business_settings set ticket_seq = $2 where business_id = $1`, [businessId, seq]);

    const expenses = [
      ["Rent", "Monthly stall rent", 8000, 25],
      ["Utilities", "Electricity bill", 2350, 18],
      ["Supplies", "Isopropyl alcohol, B-7000 glue, screws", 640, 9],
      ["Parts", "Assorted charging port flex cables", 1800, 5],
      ["Internet", "Fiber subscription", 1499, 3],
    ];
    for (const [category, description, amount, daysAgo] of expenses) {
      await client.query(
        `insert into expenses (business_id, category, description, amount, spent_on, created_by)
         values ($1, $2, $3, $4, current_date - $5::int, $6)`,
        [businessId, category, description, amount, daysAgo, ownerId],
      );
    }

    await client.query(
      `insert into notifications (business_id, type, title, body, link) values
        ($1, 'welcome', 'Welcome to the FixTrack demo', 'Everything here is sample data and resets on every deploy.', '/dashboard')`,
      [businessId],
    );

    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  }
}
