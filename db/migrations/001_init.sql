-- FixTrack initial schema
-- Multi-tenant: every tenant table carries business_id and is protected by
-- row-level security for the restricted "fixtrack_app" role that the app
-- switches to for every tenant-scoped transaction.

create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end
$$;

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------
create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null check (length(email) <= 254),
  password_hash text not null,
  full_name text not null check (length(full_name) between 1 and 120),
  phone text,
  platform_role text not null default 'user' check (platform_role in ('user', 'super_admin')),
  email_verified_at timestamptz,
  is_active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index users_email_key on users (lower(email));

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index sessions_user_idx on sessions (user_id);
create index sessions_expires_idx on sessions (expires_at);

create table auth_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  kind text not null check (kind in ('verify_email', 'reset_password')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index auth_tokens_user_idx on auth_tokens (user_id, kind);

-- ---------------------------------------------------------------------------
-- Plans & platform
-- ---------------------------------------------------------------------------
create table subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  price_monthly numeric(12,2) not null check (price_monthly >= 0),
  price_annual numeric(12,2) not null check (price_annual >= 0),
  max_users int not null check (max_users > 0),
  max_orders_per_month int check (max_orders_per_month is null or max_orders_per_month > 0),
  features text[] not null default '{}',
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into subscription_plans (code, name, description, price_monthly, price_annual, max_users, max_orders_per_month, features, sort_order) values
  ('starter', 'Starter', 'For solo technicians getting organized.', 199, 1990, 1, 50,
    '{tracking_portal,qr_tickets,basic_dashboard}', 1),
  ('professional', 'Professional', 'For growing shops with a team.', 399, 3990, 5, null,
    '{tracking_portal,qr_tickets,basic_dashboard,inventory,finance,warranty,branding,advanced_reports}', 2),
  ('business', 'Business', 'For established shops and multiple branches.', 799, 7990, 15, null,
    '{tracking_portal,qr_tickets,basic_dashboard,inventory,finance,warranty,branding,advanced_reports,branches,custom_templates,advanced_analytics,priority_support}', 3);

create table system_settings (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);
insert into system_settings (key, value) values
  ('gcash_number', ''),
  ('gcash_name', ''),
  ('support_email', ''),
  ('maintenance_notice', '');

create table announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  level text not null default 'info' check (level in ('info', 'warning')),
  is_active boolean not null default true,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Businesses (tenants)
-- ---------------------------------------------------------------------------
create table businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$'),
  owner_id uuid references users(id) on delete set null,
  owner_name text not null,
  address text,
  contact_number text,
  email text,
  category text,
  operating_hours text,
  logo_data text check (logo_data is null or length(logo_data) <= 400000),
  brand_color text check (brand_color is null or brand_color ~ '^#[0-9a-fA-F]{6}$'),
  status text not null default 'active' check (status in ('active', 'suspended')),
  suspended_reason text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index businesses_created_idx on businesses (created_at desc);

create table business_settings (
  business_id uuid primary key references businesses(id) on delete cascade,
  ticket_prefix text not null default 'FT' check (ticket_prefix ~ '^[A-Z0-9]{1,6}$'),
  ticket_seq int not null default 0,
  receipt_footer text,
  repair_terms text,
  warranty_policy text,
  default_warranty_days int not null default 30 check (default_warranty_days between 0 and 3650),
  currency text not null default 'PHP',
  notify_email_on_status boolean not null default true,
  allow_negative_stock boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role text not null check (role in ('owner', 'staff', 'technician')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id)
);
create index business_members_business_idx on business_members (business_id);

create table branches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  address text,
  contact_number text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index branches_business_idx on branches (business_id);

-- ---------------------------------------------------------------------------
-- Customers & repairs
-- ---------------------------------------------------------------------------
create table customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  full_name text not null check (length(full_name) between 1 and 120),
  phone text,
  email text,
  address text,
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id)
);
create index customers_business_idx on customers (business_id, created_at desc);
create index customers_phone_idx on customers (business_id, phone);
create index customers_email_idx on customers (business_id, lower(email));

create table repair_orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  branch_id uuid references branches(id) on delete set null,
  customer_id uuid not null,
  ticket_number text not null,
  tracking_token text not null unique,
  device_category text not null,
  device_brand text not null,
  device_model text not null,
  serial_imei text,
  reported_issue text not null,
  physical_condition text,
  accessories text,
  initial_diagnosis text,
  technician_id uuid references users(id) on delete set null,
  status text not null default 'received' check (status in (
    'received', 'under_diagnosis', 'awaiting_approval', 'awaiting_parts', 'in_progress',
    'quality_testing', 'ready_for_pickup', 'released', 'cancelled', 'unrepairable')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  estimated_cost numeric(12,2) check (estimated_cost >= 0),
  final_cost numeric(12,2) check (final_cost >= 0),
  estimated_completion date,
  received_at timestamptz not null default now(),
  completed_at timestamptz,
  released_at timestamptz,
  internal_notes text,
  customer_notes text,
  warranty_days int not null default 0 check (warranty_days between 0 and 3650),
  approval_status text not null default 'not_required'
    check (approval_status in ('not_required', 'pending', 'approved', 'declined')),
  archived_at timestamptz,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, ticket_number),
  unique (id, business_id),
  foreign key (customer_id, business_id) references customers (id, business_id)
);
create index repair_orders_business_status_idx on repair_orders (business_id, status);
create index repair_orders_business_received_idx on repair_orders (business_id, received_at desc);
create index repair_orders_business_created_idx on repair_orders (business_id, created_at);
create index repair_orders_technician_idx on repair_orders (business_id, technician_id);
create index repair_orders_customer_idx on repair_orders (customer_id);

create table repair_status_history (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  repair_order_id uuid not null,
  from_status text,
  to_status text not null,
  note text,
  is_customer_visible boolean not null default true,
  changed_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (repair_order_id, business_id) references repair_orders (id, business_id) on delete cascade
);
create index repair_status_history_order_idx on repair_status_history (repair_order_id, created_at);
create index repair_status_history_business_idx on repair_status_history (business_id, created_at desc);

create table repair_notes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  repair_order_id uuid not null,
  author_id uuid references users(id) on delete set null,
  body text not null check (length(body) between 1 and 4000),
  is_customer_visible boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (repair_order_id, business_id) references repair_orders (id, business_id) on delete cascade
);
create index repair_notes_order_idx on repair_notes (repair_order_id, created_at);

create table repair_attachments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  repair_order_id uuid not null,
  file_path text not null,
  mime_type text not null,
  size_bytes int not null check (size_bytes > 0),
  caption text,
  uploaded_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (repair_order_id, business_id) references repair_orders (id, business_id) on delete cascade
);

create table repair_approvals (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  repair_order_id uuid not null,
  amount numeric(12,2) not null check (amount >= 0),
  description text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'withdrawn')),
  requested_by uuid references users(id) on delete set null,
  requested_at timestamptz not null default now(),
  responded_at timestamptz,
  response_ip text,
  foreign key (repair_order_id, business_id) references repair_orders (id, business_id) on delete cascade
);
create index repair_approvals_order_idx on repair_approvals (repair_order_id, requested_at desc);

-- ---------------------------------------------------------------------------
-- Money
-- ---------------------------------------------------------------------------
create table payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  repair_order_id uuid,
  customer_id uuid,
  kind text not null check (kind in ('deposit', 'payment', 'refund', 'sale')),
  method text not null check (method in ('cash', 'gcash', 'maya', 'bank_transfer', 'other')),
  amount numeric(12,2) not null check (amount > 0),
  reference text,
  notes text,
  received_by uuid references users(id) on delete set null,
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (repair_order_id, business_id) references repair_orders (id, business_id),
  foreign key (customer_id, business_id) references customers (id, business_id)
);
create index payments_business_paid_idx on payments (business_id, paid_at desc);
create index payments_order_idx on payments (repair_order_id);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  category text not null,
  description text,
  amount numeric(12,2) not null check (amount > 0),
  spent_on date not null default current_date,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index expenses_business_idx on expenses (business_id, spent_on desc);

-- ---------------------------------------------------------------------------
-- Inventory & warranties (Phase 2 modules; schema in place)
-- ---------------------------------------------------------------------------
create table suppliers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  contact_person text,
  phone text,
  email text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index suppliers_business_idx on suppliers (business_id);

create table inventory_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  supplier_id uuid references suppliers(id) on delete set null,
  name text not null,
  sku text,
  category text,
  compatible_device text,
  purchase_cost numeric(12,2) not null default 0 check (purchase_cost >= 0),
  selling_price numeric(12,2) not null default 0 check (selling_price >= 0),
  quantity int not null default 0,
  min_stock int not null default 0 check (min_stock >= 0),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, sku)
);
create index inventory_items_business_idx on inventory_items (business_id);

create table inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  item_id uuid not null references inventory_items(id) on delete cascade,
  repair_order_id uuid references repair_orders(id) on delete set null,
  kind text not null check (kind in ('purchase', 'adjustment', 'repair_use', 'sale', 'return')),
  quantity_change int not null check (quantity_change <> 0),
  unit_cost numeric(12,2),
  note text,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index inventory_transactions_item_idx on inventory_transactions (item_id, created_at desc);

create table repair_parts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  repair_order_id uuid not null references repair_orders(id) on delete cascade,
  item_id uuid references inventory_items(id) on delete set null,
  name text not null,
  quantity int not null check (quantity > 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  created_at timestamptz not null default now()
);
create index repair_parts_order_idx on repair_parts (repair_order_id);

create table warranties (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  repair_order_id uuid not null references repair_orders(id) on delete cascade,
  reference_number text not null,
  coverage text,
  starts_on date not null,
  expires_on date not null,
  terms text,
  status text not null default 'active' check (status in ('active', 'expired', 'claimed', 'void')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, reference_number)
);

create table warranty_claims (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  warranty_id uuid not null references warranties(id) on delete cascade,
  description text not null,
  resolution text,
  status text not null default 'open' check (status in ('open', 'resolved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Subscriptions
-- ---------------------------------------------------------------------------
create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references businesses(id) on delete cascade,
  plan_id uuid not null references subscription_plans(id),
  status text not null check (status in ('trialing', 'active', 'expired', 'cancelled')),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'annual')),
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table subscription_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  plan_id uuid not null references subscription_plans(id),
  billing_cycle text not null check (billing_cycle in ('monthly', 'annual')),
  amount numeric(12,2) not null check (amount >= 0),
  method text not null check (method in ('gcash', 'paymongo', 'bank_transfer', 'other')),
  reference_number text not null check (length(reference_number) between 4 and 64),
  payer_name text,
  payer_number text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  submitted_by uuid references users(id) on delete set null,
  reviewed_by uuid references users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now()
);
create unique index subscription_payments_reference_key
  on subscription_payments (method, lower(reference_number)) where status <> 'rejected';
create index subscription_payments_status_idx on subscription_payments (status, created_at desc);

-- ---------------------------------------------------------------------------
-- Notifications, audit, support
-- ---------------------------------------------------------------------------
create table notifications (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  user_id uuid references users(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_business_idx on notifications (business_id, created_at desc);

create table notification_templates (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  event text not null,
  channel text not null check (channel in ('email', 'sms', 'in_app')),
  subject text,
  body text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, event, channel)
);

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references businesses(id) on delete set null,
  actor_id uuid references users(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id uuid,
  details jsonb not null default '{}',
  ip text,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on audit_logs (created_at desc);
create index audit_logs_business_idx on audit_logs (business_id, created_at desc);

create table support_tickets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  created_by uuid references users(id) on delete set null,
  subject text not null check (length(subject) between 3 and 150),
  body text not null check (length(body) between 5 and 5000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'closed')),
  admin_reply text,
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_status_idx on support_tickets (status, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    join information_schema.tables tb on tb.table_name = c.table_name and tb.table_schema = c.table_schema
    where c.table_schema = 'public' and c.column_name = 'updated_at' and tb.table_type = 'BASE TABLE'
  loop
    execute format('create trigger %I before update on %I for each row execute function set_updated_at()',
                   'trg_' || t || '_updated_at', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- Row-level security for the restricted application role
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'fixtrack_app') then
    create role fixtrack_app nologin;
  end if;
end
$$;
grant fixtrack_app to current_user;
grant usage on schema public to fixtrack_app;

create or replace function app_business_id() returns uuid
language sql stable as $$
  select nullif(current_setting('app.business_id', true), '')::uuid
$$;
grant execute on function app_business_id() to fixtrack_app;

do $$
declare t text;
begin
  foreach t in array array[
    'business_settings', 'business_members', 'branches', 'customers', 'repair_orders',
    'repair_status_history', 'repair_notes', 'repair_attachments', 'repair_approvals',
    'payments', 'expenses', 'suppliers', 'inventory_items', 'inventory_transactions',
    'repair_parts', 'warranties', 'warranty_claims', 'notifications', 'notification_templates',
    'support_tickets'
  ]
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy tenant_isolation on %I to fixtrack_app using (business_id = app_business_id()) with check (business_id = app_business_id())', t);
    execute format('grant select, insert, update, delete on %I to fixtrack_app', t);
  end loop;
end
$$;

-- Read-only / limited tenant access
alter table businesses enable row level security;
create policy tenant_self on businesses to fixtrack_app using (id = app_business_id());
grant select on businesses to fixtrack_app;
grant update (name, owner_name, address, contact_number, email, category, operating_hours, logo_data, brand_color)
  on businesses to fixtrack_app;

alter table subscriptions enable row level security;
create policy tenant_isolation on subscriptions to fixtrack_app using (business_id = app_business_id());
grant select on subscriptions to fixtrack_app;

alter table subscription_payments enable row level security;
create policy tenant_isolation on subscription_payments to fixtrack_app
  using (business_id = app_business_id()) with check (business_id = app_business_id() and status = 'pending');
grant select, insert on subscription_payments to fixtrack_app;

alter table audit_logs enable row level security;
create policy tenant_isolation on audit_logs to fixtrack_app
  using (business_id = app_business_id()) with check (business_id = app_business_id());
grant select, insert on audit_logs to fixtrack_app;

alter table users enable row level security;
create policy users_same_business on users to fixtrack_app using (
  exists (select 1 from business_members m where m.user_id = users.id and m.business_id = app_business_id())
);
grant select (id, email, full_name, phone, is_active, created_at) on users to fixtrack_app;

grant select on subscription_plans to fixtrack_app;
grant select on announcements to fixtrack_app;
