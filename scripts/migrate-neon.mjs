import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required. Copy it from Neon before running this migration.");

const sql = neon(url);
const root = process.cwd();

await sql`CREATE TABLE IF NOT EXISTS app_config (
  key TEXT PRIMARY KEY CHECK (key = 'session_secret'),
  value TEXT NOT NULL
)`;
await sql`CREATE TABLE IF NOT EXISTS users (
  email TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'sales_manager', 'sales_associate', 'ops_manager', 'ops_associate', 'sales', 'operations', 'management')),
  manager_email TEXT REFERENCES users(email),
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE TABLE IF NOT EXISTS onboarding_queue (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('draft','ready','in_progress','converted','withdrawn','unreachable')),
  assigned_ops_email TEXT REFERENCES users(email),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(email),
  payload JSONB NOT NULL,
  ticket_id TEXT
)`;
await sql`CREATE INDEX IF NOT EXISTS onboarding_queue_owner_status ON onboarding_queue(assigned_ops_email, status, created_at DESC)`;
await sql`ALTER TABLE users ALTER COLUMN salt DROP NOT NULL`;
await sql`ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL`;
await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS invite_token_hash TEXT`;
await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS invite_expires_at TIMESTAMPTZ`;
await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS zoho_connected_at TIMESTAMPTZ`;
await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true`;
await sql`CREATE TABLE IF NOT EXISTS login_rate_limit_events (
  id BIGSERIAL PRIMARY KEY,
  key_hash TEXT NOT NULL,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE INDEX IF NOT EXISTS login_rate_limit_events_key_time ON login_rate_limit_events(key_hash, attempted_at DESC)`;
await sql`CREATE TABLE IF NOT EXISTS request_rate_limit_events (
  id BIGSERIAL PRIMARY KEY,
  scope TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE INDEX IF NOT EXISTS request_rate_limit_events_scope_key_time ON request_rate_limit_events(scope, key_hash, requested_at DESC)`;
await sql`CREATE UNIQUE INDEX IF NOT EXISTS one_sales_manager ON users(role) WHERE role = 'sales_manager' AND active = true`;
await sql`CREATE UNIQUE INDEX IF NOT EXISTS one_ops_manager ON users(role) WHERE role = 'ops_manager' AND active = true`;
await sql`CREATE TABLE IF NOT EXISTS former_staff (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role = 'sales'),
  departed_at DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  sales_owner_email TEXT NOT NULL REFERENCES users(email),
  ops_owner_email TEXT REFERENCES users(email),
  payment_id TEXT,
  payload JSONB NOT NULL
)`;
await sql`ALTER TABLE tickets ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 0`;
await sql`CREATE UNIQUE INDEX IF NOT EXISTS unique_ticket_payment_id ON tickets(payment_id) WHERE payment_id IS NOT NULL AND payment_id <> ''`;
await sql`CREATE INDEX IF NOT EXISTS ticket_search_index ON tickets(email, phone, student_id)`;
await sql`CREATE TABLE IF NOT EXISTS historic_review_records (
  id TEXT PRIMARY KEY,
  source_filename TEXT NOT NULL,
  source_row INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('draft', 'needs_clarification', 'ready', 'created')),
  draft JSONB NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(email),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  final_ticket_id TEXT REFERENCES tickets(id)
)`;
await sql`CREATE TABLE IF NOT EXISTS historic_review_events (
  id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL REFERENCES historic_review_records(id),
  event_type TEXT NOT NULL,
  body TEXT NOT NULL,
  actor TEXT NOT NULL REFERENCES users(email),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE TABLE IF NOT EXISTS historic_ticket_release_runs (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('running', 'completed')),
  requested_by TEXT NOT NULL REFERENCES users(email),
  target_count INTEGER NOT NULL,
  created_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
)`;
await sql`CREATE UNIQUE INDEX IF NOT EXISTS one_running_historic_ticket_release ON historic_ticket_release_runs ((status)) WHERE status = 'running'`;
await sql`CREATE TABLE IF NOT EXISTS historic_ticket_release_items (
  run_id TEXT NOT NULL REFERENCES historic_ticket_release_runs(id),
  review_id TEXT NOT NULL REFERENCES historic_review_records(id),
  state TEXT NOT NULL CHECK (state IN ('pending', 'processing', 'created', 'failed')),
  ticket_id TEXT REFERENCES tickets(id),
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  lease_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, review_id)
)`;
await sql`CREATE INDEX IF NOT EXISTS historic_ticket_release_items_run_state ON historic_ticket_release_items(run_id, state, lease_expires_at)`;
await sql`CREATE INDEX IF NOT EXISTS historic_review_state_updated ON historic_review_records(state, updated_at DESC)`;
await sql`ALTER TABLE historic_review_records DROP CONSTRAINT IF EXISTS historic_review_records_state_check`;
await sql`ALTER TABLE historic_review_records ADD CONSTRAINT historic_review_records_state_check CHECK (state IN ('draft', 'needs_clarification', 'ready', 'created', 'discarded'))`;
await sql`CREATE TABLE IF NOT EXISTS ticket_events (
  event_id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  event_type TEXT NOT NULL,
  body TEXT NOT NULL,
  actor TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE INDEX IF NOT EXISTS ticket_events_ticket_occurred_at ON ticket_events(ticket_id, occurred_at)`;
await sql`CREATE OR REPLACE FUNCTION deny_ticket_event_mutation() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'ticket_events are append-only'; END; $$ LANGUAGE plpgsql`;
await sql`DROP TRIGGER IF EXISTS ticket_events_append_only ON ticket_events`;
await sql`CREATE TRIGGER ticket_events_append_only BEFORE UPDATE OR DELETE ON ticket_events FOR EACH ROW EXECUTE FUNCTION deny_ticket_event_mutation()`;
await sql`CREATE TABLE IF NOT EXISTS ticket_work_items (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  title TEXT NOT NULL,
  work_type TEXT NOT NULL,
  owner_email TEXT NOT NULL REFERENCES users(email),
  due_on DATE,
  due_at TIMESTAMPTZ,
  status TEXT NOT NULL CHECK (status IN ('open', 'completed')),
  created_at TIMESTAMPTZ NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(email),
  completed_at TIMESTAMPTZ,
  completed_by TEXT REFERENCES users(email)
)`;
await sql`ALTER TABLE ticket_work_items ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ`;
await sql`UPDATE ticket_work_items SET due_at = due_on::timestamp AT TIME ZONE 'Asia/Kolkata' WHERE due_at IS NULL AND due_on IS NOT NULL`;
await sql`CREATE INDEX IF NOT EXISTS ticket_work_items_owner_status ON ticket_work_items(owner_email, status, due_on)`;
await sql`CREATE TABLE IF NOT EXISTS integration_jobs (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  job_type TEXT NOT NULL CHECK (job_type = 'email_notification'),
  payload JSONB NOT NULL,
  dedupe_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'retrying', 'processing', 'succeeded', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  run_after TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
)`;
await sql`ALTER TABLE integration_jobs ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ`;
await sql`ALTER TABLE integration_jobs DROP CONSTRAINT IF EXISTS integration_jobs_status_check`;
await sql`ALTER TABLE integration_jobs ADD CONSTRAINT integration_jobs_status_check CHECK (status IN ('pending', 'retrying', 'processing', 'succeeded', 'failed'))`;
await sql`CREATE UNIQUE INDEX IF NOT EXISTS active_integration_job_dedupe ON integration_jobs(dedupe_key) WHERE status IN ('pending', 'retrying')`;
await sql`CREATE TABLE IF NOT EXISTS sla_policies (
  policy_key TEXT PRIMARY KEY CHECK (policy_key IN ('onboarding_start', 'learner_reply', 'lms_access')),
  label TEXT NOT NULL,
  target_minutes INTEGER NOT NULL CHECK (target_minutes BETWEEN 15 AND 10080),
  escalation_minutes INTEGER NOT NULL CHECK (escalation_minutes >= target_minutes AND escalation_minutes <= 20160),
  active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`INSERT INTO sla_policies (policy_key, label, target_minutes, escalation_minutes) VALUES
  ('onboarding_start', 'Start onboarding', 240, 480),
  ('learner_reply', 'Respond to learner', 120, 240),
  ('lms_access', 'Grant TrainerCentral access', 240, 480)
  ON CONFLICT (policy_key) DO NOTHING`;
await sql`CREATE TABLE IF NOT EXISTS sla_alerts (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  policy_key TEXT NOT NULL REFERENCES sla_policies(policy_key),
  alert_level TEXT NOT NULL CHECK (alert_level IN ('target', 'escalation')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(ticket_id, policy_key, alert_level)
)`;
await sql`CREATE TABLE IF NOT EXISTS learner_outcomes (
  ticket_id TEXT PRIMARY KEY REFERENCES tickets(id),
  status TEXT NOT NULL CHECK (status IN ('not_started', 'active', 'future_onboarding', 'dropped_off')),
  drop_off_reason TEXT CHECK (drop_off_reason IN ('payment_issue', 'no_response', 'schedule_or_batch_mismatch', 'sales_expectation_mismatch', 'personal_reason', 'program_change', 'other')),
  drop_off_date DATE,
  notes TEXT NOT NULL DEFAULT '',
  updated_by TEXT REFERENCES users(email),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((status = 'dropped_off' AND drop_off_reason IS NOT NULL AND drop_off_date IS NOT NULL) OR (status <> 'dropped_off' AND drop_off_reason IS NULL AND drop_off_date IS NULL))
)`;
await sql`CREATE TABLE IF NOT EXISTS payment_plans (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  version INTEGER NOT NULL CHECK (version >= 1),
  agreed_total_paise BIGINT NOT NULL CHECK (agreed_total_paise >= 0),
  scheduled_total_paise BIGINT,
  monthly_installment_paise BIGINT NOT NULL CHECK (monthly_installment_paise > 0),
  tenure_months INTEGER NOT NULL CHECK (tenure_months BETWEEN 1 AND 120),
  starts_on DATE,
  source TEXT NOT NULL CHECK (source IN ('sales_initial', 'operations_revision', 'historic_import')),
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(email),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  superseded_at TIMESTAMPTZ,
  superseded_by TEXT REFERENCES users(email),
  UNIQUE (ticket_id, version)
)`;
await sql`ALTER TABLE payment_plans ADD COLUMN IF NOT EXISTS scheduled_total_paise BIGINT`;
await sql`UPDATE payment_plans SET scheduled_total_paise = monthly_installment_paise * tenure_months WHERE scheduled_total_paise IS NULL`;
await sql`CREATE UNIQUE INDEX IF NOT EXISTS one_active_payment_plan_per_ticket ON payment_plans(ticket_id) WHERE superseded_at IS NULL`;
await sql`CREATE TABLE IF NOT EXISTS payment_ledger_entries (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  amount_paise BIGINT NOT NULL CHECK (amount_paise <> 0),
  paid_on DATE NOT NULL,
  payment_reference TEXT,
  payment_method TEXT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('payment', 'adjustment', 'refund', 'historic_import')),
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(email),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`ALTER TABLE payment_ledger_entries ADD COLUMN IF NOT EXISTS installment_key TEXT`;
await sql`CREATE UNIQUE INDEX IF NOT EXISTS unique_payment_reference ON payment_ledger_entries(lower(payment_reference)) WHERE payment_reference IS NOT NULL AND payment_reference <> ''`;
await sql`CREATE INDEX IF NOT EXISTS payment_ledger_ticket_date ON payment_ledger_entries(ticket_id, paid_on)`;
await sql`CREATE TABLE IF NOT EXISTS razorpay_payment_links (
  id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES tickets(id), installment_key TEXT NOT NULL,
  requested_amount_paise BIGINT NOT NULL CHECK (requested_amount_paise > 0), razorpay_link_id TEXT NOT NULL UNIQUE, short_url TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('created', 'paid', 'partially_paid', 'expired', 'cancelled', 'requires_review', 'failed')),
  razorpay_payment_id TEXT UNIQUE, paid_amount_paise BIGINT, expires_at TIMESTAMPTZ, paid_at TIMESTAMPTZ, reason TEXT,
  created_by TEXT REFERENCES users(email), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE UNIQUE INDEX IF NOT EXISTS one_active_razorpay_link_per_installment ON razorpay_payment_links(ticket_id, installment_key) WHERE status IN ('created', 'partially_paid')`;
await sql`CREATE INDEX IF NOT EXISTS razorpay_links_ticket_created ON razorpay_payment_links(ticket_id, created_at DESC)`;
await sql`CREATE TABLE IF NOT EXISTS historic_imports (
  id TEXT PRIMARY KEY,
  source_filename TEXT NOT NULL,
  learner_count INTEGER NOT NULL CHECK (learner_count >= 0),
  collection_count INTEGER NOT NULL CHECK (collection_count >= 0),
  imported_by TEXT NOT NULL REFERENCES users(email),
  imported_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE INDEX IF NOT EXISTS historic_imports_imported_at ON historic_imports(imported_at DESC)`;
await sql`CREATE TABLE IF NOT EXISTS shared_inbox_messages (
  id TEXT PRIMARY KEY,
  zoho_message_id TEXT NOT NULL UNIQUE,
  from_address TEXT NOT NULL,
  to_address TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_html TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL,
  has_attachment BOOLEAN NOT NULL DEFAULT false,
  ticket_id TEXT REFERENCES tickets(id),
  assigned_to TEXT REFERENCES users(email),
  match_status TEXT NOT NULL CHECK (match_status IN ('matched', 'needs_matching', 'ignored')),
  match_reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  matched_at TIMESTAMPTZ
)`;
await sql`CREATE INDEX IF NOT EXISTS shared_inbox_messages_status_received_at ON shared_inbox_messages(match_status, received_at DESC)`;
await sql`CREATE INDEX IF NOT EXISTS shared_inbox_messages_assigned_to_received_at ON shared_inbox_messages(assigned_to, received_at DESC) WHERE assigned_to IS NOT NULL`;
await sql`CREATE TABLE IF NOT EXISTS zoho_shared_inbox_webhook (
  id BOOLEAN PRIMARY KEY CHECK (id),
  hook_secret TEXT NOT NULL,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE TABLE IF NOT EXISTS zoho_connection (
  id BOOLEAN PRIMARY KEY CHECK (id),
  refresh_token TEXT NOT NULL,
  account_id TEXT NOT NULL,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE TABLE IF NOT EXISTS user_zoho_connections (
  email TEXT PRIMARY KEY REFERENCES users(email),
  refresh_token TEXT NOT NULL,
  account_id TEXT NOT NULL,
  sender_address TEXT NOT NULL,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_verified_at TIMESTAMPTZ
)`;
await sql`CREATE TABLE IF NOT EXISTS communication_send_attempts (
  attempt_id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE TABLE IF NOT EXISTS trainercentral_connection (
  id BOOLEAN PRIMARY KEY CHECK (id),
  refresh_token TEXT NOT NULL,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE TABLE IF NOT EXISTS trainercentral_courses (
  course_id TEXT PRIMARY KEY,
  course_name TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  course_url TEXT NOT NULL DEFAULT '',
  publish_status TEXT NOT NULL DEFAULT '',
  enrolled_count INTEGER NOT NULL DEFAULT 0,
  trainer_name TEXT NOT NULL DEFAULT '',
  synced_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY,
  program_key TEXT NOT NULL,
  name TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('online', 'offline')),
  schedule TEXT NOT NULL CHECK (schedule IN ('morning', 'evening')),
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`ALTER TABLE batches ADD COLUMN IF NOT EXISTS start_date DATE`;
await sql`ALTER TABLE batches ADD COLUMN IF NOT EXISTS end_date DATE`;
await sql`ALTER TABLE batches ADD COLUMN IF NOT EXISTS trainer TEXT`;
await sql`ALTER TABLE batches ADD COLUMN IF NOT EXISTS college TEXT`;
await sql`ALTER TABLE batches ADD COLUMN IF NOT EXISTS trainercentral_course_id TEXT`;
await sql`ALTER TABLE batches ADD COLUMN IF NOT EXISTS trainercentral_course_ids JSONB NOT NULL DEFAULT '[]'::jsonb`;
await sql`UPDATE batches SET trainercentral_course_ids = jsonb_build_array(trainercentral_course_id) WHERE jsonb_array_length(trainercentral_course_ids) = 0 AND trainercentral_course_id IS NOT NULL AND trainercentral_course_id <> ''`;
await sql`ALTER TABLE batches ADD COLUMN IF NOT EXISTS delivery_type TEXT NOT NULL DEFAULT 'live' CHECK (delivery_type IN ('live', 'pre_recorded'))`;
await sql`CREATE UNIQUE INDEX IF NOT EXISTS unique_batch_name_per_program ON batches(program_key, lower(name))`;
await sql`CREATE INDEX IF NOT EXISTS batches_trainercentral_course_id ON batches(trainercentral_course_id) WHERE trainercentral_course_id IS NOT NULL AND trainercentral_course_id <> ''`;
await sql`CREATE TABLE IF NOT EXISTS trainercentral_learning_snapshots (
  ticket_id TEXT PRIMARY KEY REFERENCES tickets(id),
  course_id TEXT NOT NULL,
  course_member_id TEXT NOT NULL,
  progress_percent NUMERIC(5, 2),
  completed_lessons INTEGER,
  total_lessons INTEGER,
  completion TEXT NOT NULL DEFAULT 'unavailable' CHECK (completion IN ('completed', 'in_progress', 'not_started', 'unavailable')),
  completion_date DATE,
  latest_score_percent NUMERIC(5, 2),
  best_score_percent NUMERIC(5, 2),
  test_attempt_count INTEGER NOT NULL DEFAULT 0,
  passed_assessment_count INTEGER NOT NULL DEFAULT 0,
  total_assessment_count INTEGER NOT NULL DEFAULT 0,
  last_activity_at TEXT,
  source_status TEXT NOT NULL DEFAULT 'unavailable' CHECK (source_status IN ('synced', 'unavailable', 'failed')),
  last_error TEXT,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE TABLE IF NOT EXISTS trainercentral_attendance_imports (
  id TEXT PRIMARY KEY,
  source_filename TEXT NOT NULL,
  source_sha256 TEXT NOT NULL UNIQUE,
  row_count INTEGER NOT NULL,
  imported_by TEXT NOT NULL REFERENCES users(email),
  imported_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE TABLE IF NOT EXISTS trainercentral_attendance_records (
  id TEXT PRIMARY KEY,
  import_id TEXT NOT NULL REFERENCES trainercentral_attendance_imports(id),
  ticket_id TEXT NOT NULL REFERENCES tickets(id),
  course_id TEXT NOT NULL,
  session_date DATE NOT NULL,
  session_title TEXT NOT NULL,
  scheduled_minutes INTEGER NOT NULL CHECK (scheduled_minutes >= 0),
  attended_minutes INTEGER NOT NULL CHECK (attended_minutes >= 0 AND attended_minutes <= scheduled_minutes),
  status TEXT NOT NULL CHECK (status IN ('present', 'late', 'absent', 'excused')),
  imported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(ticket_id, course_id, session_date, session_title)
)`;
await sql`CREATE INDEX IF NOT EXISTS trainercentral_attendance_ticket_id ON trainercentral_attendance_records(ticket_id)`;

// Backfill the existing permanent record timeline once; event IDs make reruns safe.
for (const row of await sql`SELECT id, payload FROM tickets`) {
  const payload = typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload;
  const events = payload.activity ?? [{ id: `legacy-${row.id}`, type: "submitted", body: "Sale submitted", actor: payload.createdBy ?? "system", createdAt: payload.createdAt }];
  for (const event of events) {
    await sql`INSERT INTO ticket_events (event_id, ticket_id, event_type, body, actor, occurred_at)
      VALUES (${event.id}, ${String(row.id)}, ${event.type}, ${event.body}, ${event.actor}, ${event.createdAt}) ON CONFLICT (event_id) DO NOTHING`;
  }
  for (const item of payload.workItems ?? []) {
    await sql`INSERT INTO ticket_work_items (id, ticket_id, title, work_type, owner_email, due_on, due_at, status, created_at, created_by, completed_at, completed_by)
      VALUES (${item.id}, ${String(row.id)}, ${item.title}, ${item.type}, ${item.ownerEmail}, ${item.dueOn ?? null}, ${item.dueAt ? `${item.dueAt}+05:30` : null}, ${item.status}, ${item.createdAt}, ${item.createdBy}, ${item.completedAt ?? null}, ${item.completedBy ?? null})
      ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, completed_at = EXCLUDED.completed_at, completed_by = EXCLUDED.completed_by`;
  }
}

const importLocalData = process.env.IMPORT_LOCAL_DATA === "true";
let users = [];
let sessionSecret = "";
if (importLocalData) {
  try {
    const auth = JSON.parse(await readFile(`${root}/.data/auth.json`, "utf8"));
    users = auth.users ?? [auth];
    sessionSecret = auth.sessionSecret;
  } catch {}
}

for (const user of users) {
  await sql`INSERT INTO users (email, full_name, role, manager_email, salt, password_hash, invite_token_hash, invite_expires_at)
    VALUES (${user.email}, ${user.fullName}, ${user.role}, null, ${user.salt ?? null}, ${user.passwordHash ?? null}, ${user.inviteTokenHash ?? null}, ${user.inviteExpiresAt ?? null})
    ON CONFLICT (email) DO NOTHING`;
}
for (const user of users) {
  if (user.managerEmail) await sql`UPDATE users SET manager_email = ${user.managerEmail} WHERE email = ${user.email} AND manager_email IS NULL`;
}
if (sessionSecret) {
  await sql`INSERT INTO app_config (key, value) VALUES ('session_secret', ${sessionSecret}) ON CONFLICT (key) DO NOTHING`;
}

let tickets = [];
if (importLocalData) {
  try { tickets = JSON.parse(await readFile(`${root}/.data/tickets.json`, "utf8")); } catch {}
}
for (const ticket of tickets) {
  const studentId = ticket.studentId ?? `LEGACY-${ticket.id}`;
  const salesOwnerEmail = ticket.salesOwnerEmail ?? ticket.createdBy;
  await sql`INSERT INTO tickets (id, student_id, status, created_at, email, phone, sales_owner_email, ops_owner_email, payment_id, payload)
    VALUES (${ticket.id}, ${studentId}, ${ticket.status ?? 'submitted'}, ${ticket.createdAt}, ${ticket.email}, ${ticket.phone}, ${salesOwnerEmail}, ${ticket.opsOwnerEmail || null}, ${ticket.paymentId || null}, ${JSON.stringify(ticket)}::jsonb)
    ON CONFLICT (id) DO NOTHING`;
}

console.log(`Neon schema migration complete${importLocalData ? `: ${users.length} users and ${tickets.length} tickets copied` : "; local data import skipped"}.`);
