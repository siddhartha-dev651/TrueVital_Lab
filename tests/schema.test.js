import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const OWNER_A = "11111111-1111-4111-8111-111111111111";
const OWNER_B = "22222222-2222-4222-8222-222222222222";
const COLLECTOR_A = "33333333-3333-4333-8333-333333333333";

async function setupDB(t) {
  const db = new PGlite();
  t.after(() => db.close());
  // Minimal Supabase-managed objects so real PostgreSQL executes the schema offline.
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    grant usage on schema auth to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, email text);
    insert into auth.users values
      ('${OWNER_A}', 'owner-a@truvitals.in'),
      ('${OWNER_B}', 'owner-b@citycare.in'),
      ('${COLLECTOR_A}', 'collector-a@truvitals.in');
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('test.claims', true), ''), '{}')::jsonb
    $$;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(auth.jwt()->>'sub', '')::uuid
    $$;
    create schema storage;
    grant usage on schema storage to anon, authenticated, service_role;
    create table storage.objects (bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant select, insert, update, delete on storage.objects to authenticated, service_role;
    create table storage.buckets (
      id text primary key,
      name text,
      public boolean,
      file_size_limit int,
      allowed_mime_types text[]
    );
  `);
  const sql = readFileSync("supabase_schema.sql", "utf8");
  await db.exec(sql);
  await db.exec(sql); // Verify idempotency
  return db;
}

const claims = (sub, email) =>
  `set test.claims = '${JSON.stringify({ sub, email })}'`;

test("multi-tenant schema applies twice, seeds labs via RPC, and enforces strict RLS isolation", async (t) => {
  const db = await setupDB(t);
  const scalar = async (q) => Object.values((await db.query(q)).rows[0])[0];
  const rows = async (q) => (await db.query(q)).rows;

  // Private storage buckets exist
  assert.equal(
    await scalar("select count(*)::int from storage.buckets where not public"),
    2,
  );

  // Anonymous callers cannot create labs
  await db.exec("set role anon");
  await assert.rejects(
    db.query(
      "select create_lab_with_defaults('hack-lab', 'Hack Lab', '9876543210')",
    ),
    /denied/,
  );

  // Owner A creates TruVitals demo lab atomically
  await db.exec(`reset role; set role authenticated; ${claims(OWNER_A, "owner-a@truvitals.in")}`);
  const labA = (
    await rows(
      `select * from create_lab_with_defaults(
        'truvitals-demo', 'TruVitals Diagnostics', '9876543210',
        'Accurate Reports. Zero Wait.', '9876543210', '14 MG Road', 'Indore',
        'truvitals@upi', null, 500, 100, 'Owner A',
        '{"452001":[1,1,1,1]}'::jsonb
      )`,
    )
  )[0];
  assert.equal(labA.slug, "truvitals-demo");
  assert.equal(
    await scalar(
      `select count(*)::int from tests_catalog where lab_id = '${labA.id}'`,
    ),
    21,
  );
  assert.equal(
    await scalar(
      `select count(*)::int from inventory_kits where lab_id = '${labA.id}'`,
    ),
    8,
  );

  // Owner B creates CityCare demo lab atomically (identical test/kit IDs coexist)
  await db.exec(claims(OWNER_B, "owner-b@citycare.in"));
  const labB = (
    await rows(
      `select * from create_lab_with_defaults(
        'citycare-demo', 'CityCare Pathology Lab', '9822001122',
        'Trusted Diagnostics.', '9822001122', '208 FC Road', 'Pune',
        'citycare@upi', null, 700, 80, 'Owner B',
        '{"411004":[1,1,1,1]}'::jsonb
      )`,
    )
  )[0];
  assert.equal(labB.slug, "citycare-demo");
  assert.equal(
    await scalar(
      `select count(*)::int from tests_catalog where lab_id = '${labB.id}'`,
    ),
    21,
  );

  // Add a doctor to Lab A only
  await db.exec(claims(OWNER_A, "owner-a@truvitals.in"));
  await db.exec(
    `insert into doctors_ledger (lab_id, id, name) values ('${labA.id}', 'doc0', 'Dr. Aditi Sharma')`,
  );

  // Owner A updates Lab A stock; Lab B stock stays unchanged
  await db.exec(`select adjust_stock('${labA.id}', 'kit3', 1)`);
  await db.exec(`select adjust_stock('${labB.id}', 'kit3', 1)`); // ignored cross-tenant
  await db.exec(`update tests_catalog set active = false where lab_id = '${labA.id}' and id = 'cbc'`);

  // Owner B sees only Lab B rows (zero Lab A doctors, zero Lab A inventory edits)
  await db.exec(claims(OWNER_B, "owner-b@citycare.in"));
  assert.equal(await scalar("select count(*)::int from doctors_ledger"), 0);
  assert.equal(
    await scalar(`select current_stock from inventory_kits where lab_id = '${labB.id}' and id = 'kit3'`),
    5,
  );
  assert.equal(
    await scalar(`select count(*)::int from labs where id = '${labA.id}'`),
    0,
  );
  assert.equal(
    await scalar(`select count(*)::int from inventory_kits where lab_id = '${labA.id}'`),
    0,
  );

  // Anonymous reads: public_labs hides owner_user_id; raw labs/bookings/doctors/inventory/invites denied
  await db.exec("reset role; set role anon");
  const pubLabA = await rows(
    "select * from get_public_lab_by_slug('truvitals-demo')",
  );
  assert.equal(pubLabA.length, 1);
  assert.equal("owner_user_id" in pubLabA[0], false);
  assert.equal(await scalar("select count(*)::int from public_labs"), 2);
  assert.equal(
    await scalar(
      `select count(*)::int from tests_catalog where lab_id = '${labA.id}'`,
    ),
    20,
  );
  assert.equal(
    await scalar(
      `select count(*)::int from tests_catalog where lab_id = '${labB.id}'`,
    ),
    21,
  );
  for (const tbl of [
    "labs",
    "bookings",
    "doctors_ledger",
    "inventory_kits",
    "lab_invites",
    "lab_members",
    "audit_events",
  ]) {
    await assert.rejects(db.query(`select * from ${tbl}`), /denied/);
  }

  // Anonymous can INSERT a confirmed, unpaid booking for an active lab, NEVER paid or report_ready
  await db.exec(`
    insert into bookings (id, lab_id, booking_code, name, phone, mode, members, date, slot, pin, items, total, payment, paid, status)
    values ('TV-TEST-001', '${labA.id}', 'TV-TEST-001', 'Priya Singh', '9876543210', 'Home', 1, current_date + 2, '6:30–8 AM', '452001', '[]'::jsonb, 250, 'UPI', false, 'confirmed')
  `);
  await assert.rejects(
    db.exec(`
      insert into bookings (id, lab_id, booking_code, name, phone, mode, members, date, slot, pin, items, total, payment, paid, status)
      values ('TV-BAD-001', '${labA.id}', 'TV-BAD-001', 'Bad', '9876543210', 'Lab', 1, current_date + 2, '8–10 AM', null, '[]'::jsonb, 250, 'UPI', true, 'confirmed')
    `),
    /row-level security/,
  );

  // track_public_booking works strictly per lab + code + phone_last4 with no private columns
  const tracked = await rows(
    "select * from track_public_booking('truvitals-demo', 'TV-TEST-001', '3210')",
  );
  assert.equal(tracked.length, 1);
  assert.equal(tracked[0].status, "confirmed");
  assert.equal("report_pdf_path" in tracked[0], false);
  assert.equal("prescription_path" in tracked[0], false);
  assert.equal("phone" in tracked[0], false);
  // Cross-lab and wrong last4 both return 0 rows
  assert.equal(
    (
      await rows(
        "select * from track_public_booking('citycare-demo', 'TV-TEST-001', '3210')",
      )
    ).length,
    0,
  );
  assert.equal(
    (
      await rows(
        "select * from track_public_booking('truvitals-demo', 'TV-TEST-001', '9999')",
      )
    ).length,
    0,
  );
});

test("invites, collector scoping, slot capacity per lab, and storage bucket RLS", async (t) => {
  const db = await setupDB(t);
  const rows = async (q) => (await db.query(q)).rows;

  await db.exec(`set role authenticated; ${claims(OWNER_A, "owner-a@truvitals.in")}`);
  const labA = (
    await rows(
      `select * from create_lab_with_defaults(
        'truvitals-demo', 'TruVitals Diagnostics', '9876543210',
        'Tag', '9876543210', 'Addr', 'Indore', 'tv@upi', null, 500, 100, 'Owner A',
        '{"452001":[1,1,1,1]}'::jsonb
      )`,
    )
  )[0];
  await db.exec(claims(OWNER_B, "owner-b@citycare.in"));
  const labB = (
    await rows(
      `select * from create_lab_with_defaults(
        'citycare-demo', 'CityCare Lab', '9822001122',
        'Tag', '9822001122', 'Addr', 'Pune', 'cc@upi', null, 700, 80, 'Owner B',
        '{"452001":[1,1,1,1]}'::jsonb
      )`,
    )
  )[0];

  // Cross-tenant booking creation and independent slot capacity on the same PIN
  await db.exec(claims(OWNER_A, "owner-a@truvitals.in"));
  await db.exec(`
    insert into bookings (id, lab_id, booking_code, name, phone, mode, members, date, slot, pin, items, total, payment, paid, status, collector)
    values ('TV-JOB-1', '${labA.id}', 'TV-JOB-1', 'Rohan', '9876504321', 'Home', 1, current_date + 2, '8–10 AM', '452001', '[{"id":"cbc"}]'::jsonb, 250, 'Cash', false, 'collector_assigned', 'collector-a@truvitals.in')
  `);
  await assert.rejects(
    db.exec(`
      insert into bookings (id, lab_id, booking_code, name, phone, mode, members, date, slot, pin, items, total, payment, paid, status)
      values ('TV-FULL-1', '${labA.id}', 'TV-FULL-1', 'Full', '9876504322', 'Home', 1, current_date + 2, '8–10 AM', '452001', '[{"id":"cbc"}]'::jsonb, 250, 'Cash', false, 'confirmed')
    `),
    /Slot full/,
  );

  // Lab B still has full slot capacity on the exact same PIN & slot
  await db.exec(claims(OWNER_B, "owner-b@citycare.in"));
  await db.exec(`
    insert into bookings (id, lab_id, booking_code, name, phone, mode, members, date, slot, pin, items, total, payment, paid, status)
    values ('CC-JOB-1', '${labB.id}', 'CC-JOB-1', 'Ananya', '9822001122', 'Home', 1, current_date + 2, '8–10 AM', '452001', '[{"id":"cbc"}]'::jsonb, 280, 'UPI', false, 'confirmed')
  `);

  // Owner A invites collector, collector joins once, cannot reuse invite
  await db.exec(claims(OWNER_A, "owner-a@truvitals.in"));
  await db.exec(`
    insert into lab_invites (lab_id, invite_code, role, display_name, expires_at)
    values ('${labA.id}', 'JOIN1234', 'collector', 'Amit Collector', now() + interval '7 days')
  `);

  // Storage RLS: Owner A allowed only under labA prefix
  await db.exec(
    `insert into storage.objects (bucket_id, name) values ('reports', '${labA.id}/TV-JOB-1/r.pdf')`,
  );
  await assert.rejects(
    db.exec(
      `insert into storage.objects (bucket_id, name) values ('reports', '${labB.id}/CC-JOB-1/r.pdf')`,
    ),
    /row-level security/,
  );

  // Collector redeems invite code and completes assigned job
  await db.exec(claims(COLLECTOR_A, "collector-a@truvitals.in"));
  const joined = (await rows("select join_lab_by_invite('JOIN1234') as res"))[0]
    .res;
  assert.equal(joined.role, "collector");
  assert.equal(joined.lab_id, labA.id);
  await assert.rejects(
    db.exec("select join_lab_by_invite('JOIN1234')"),
    /Invalid, used, or expired/,
  );
  assert.equal((await rows("select id from bookings")).length, 1);
  await db.exec("select collect_job('TV-JOB-1', 'UPI')");
  assert.equal((await rows("select id from bookings")).length, 0);
});
