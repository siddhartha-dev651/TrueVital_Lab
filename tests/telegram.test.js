import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  bookingInlineKeyboard,
  escHtml,
  formatBookingAlert,
  generateLinkCode,
} from "../server/telegram.js";
import webhook from "../api/telegram/webhook.js";
import linkCode from "../api/telegram/link-code.js";

const OWNER_A = "11111111-1111-4111-8111-111111111111";
const OWNER_B = "22222222-2222-4222-8222-222222222222";

function mockCall(handler, { method = "POST", headers = {}, body = {}, url = "/" } = {}) {
  const resHeaders = {};
  let ended = false;
  const res = {
    code: 200,
    data: undefined,
    setHeader(k, v) {
      resHeaders[k.toLowerCase()] = v;
    },
    status(c) {
      this.code = c;
      return this;
    },
    json(obj) {
      this.data = obj;
      ended = true;
      return { code: this.code, data: obj, headers: resHeaders };
    },
    end() {
      ended = true;
      return { code: this.code, headers: resHeaders };
    },
  };
  return handler({ method, headers, body, url, socket: { remoteAddress: "tg-test" } }, res).then(
    (result) => (ended ? { code: res.code, data: res.data, headers: resHeaders } : result),
  );
}

test("telegram migration applies twice cleanly and enforces lab-scoped RLS", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());

  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    grant usage on schema auth to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, email text);
    insert into auth.users values
      ('${OWNER_A}', 'owner-a@truvitals.in'),
      ('${OWNER_B}', 'owner-b@citycare.in');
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

  await db.exec(readFileSync("supabase_schema.sql", "utf8"));
  const tgSql = readFileSync("supabase/telegram_bot_phase1.sql", "utf8");
  await db.exec(tgSql);
  await db.exec(tgSql); // idempotent

  const scalar = async (q) => Object.values((await db.query(q)).rows[0])[0];
  const rows = async (q) => (await db.query(q)).rows;

  await db.exec(`set role authenticated; set test.claims = '{"sub":"${OWNER_A}","email":"owner-a@truvitals.in"}'`);
  const labA = (
    await rows(
      "select * from create_lab_with_defaults('lab-a', 'Lab A', '9876543210')",
    )
  )[0];
  await db.exec(`set test.claims = '{"sub":"${OWNER_B}","email":"owner-b@citycare.in"}'`);
  const labB = (
    await rows(
      "select * from create_lab_with_defaults('lab-b', 'Lab B', '9822001122')",
    )
  )[0];

  // Service role inserts link for Lab A
  await db.exec("reset role; set role service_role");
  await db.exec(`
    insert into staff_telegram_links (telegram_user_id, telegram_chat_id, telegram_username, user_id, lab_id, role)
    values (123456789, 123456789, 'ownera_tg', '${OWNER_A}', '${labA.id}', 'owner')
  `);
  await db.exec(`
    insert into telegram_link_codes (code, user_id, lab_id, role)
    values ('TVL-4829', '${OWNER_A}', '${labA.id}', 'owner')
  `);

  // Owner A sees Lab A link & code
  await db.exec(`reset role; set role authenticated; set test.claims = '{"sub":"${OWNER_A}","email":"owner-a@truvitals.in"}'`);
  assert.equal(await scalar("select count(*)::int from staff_telegram_links"), 1);
  assert.equal(await scalar("select count(*)::int from telegram_link_codes"), 1);

  // Owner B sees 0 Lab A links & 0 Lab A codes
  await db.exec(`set test.claims = '{"sub":"${OWNER_B}","email":"owner-b@citycare.in"}'`);
  assert.equal(await scalar("select count(*)::int from staff_telegram_links"), 0);
  assert.equal(await scalar("select count(*)::int from telegram_link_codes"), 0);
  assert.notEqual(labA.id, labB.id);

  // Anonymous denied completely
  await db.exec("reset role; set role anon");
  await assert.rejects(db.query("select * from staff_telegram_links"), /denied/);
  await assert.rejects(db.query("select * from telegram_link_codes"), /denied/);
});

test("telegram helpers escape HTML and build expected buttons/codes", () => {
  assert.match(generateLinkCode(), /^TVL-\d{4}$/);
  assert.equal(escHtml("<b>A & B</b>"), "&lt;b&gt;A &amp; B&lt;/b&gt;");
  const kb = bookingInlineKeyboard("TV-DEMO-101");
  assert.deepEqual(
    kb.inline_keyboard[0].map((b) => b.callback_data),
    ["confirm:TV-DEMO-101", "collected:TV-DEMO-101", "done:TV-DEMO-101"],
  );
  const text = formatBookingAlert(
    {
      id: "TV-DEMO-101",
      booking_code: "TV-DEMO-101",
      name: "Priya <Test>",
      phone: "9876543210",
      mode: "Home",
      address: "14 MG Road",
      items: [{ name: "CBC" }],
      total: 350,
      payment: "UPI",
      paid: false,
      status: "confirmed",
    },
    "TruVitals & Co",
  );
  assert.ok(text.includes("TruVitals &amp; Co"));
  assert.ok(text.includes("Priya &lt;Test&gt;"));
  assert.ok(text.includes("₹350"));
});

test("telegram webhook rejects invalid secret token and link-code rejects missing env/auth", async () => {
  process.env.TELEGRAM_WEBHOOK_SECRET = "super-secret-token";
  assert.equal((await mockCall(webhook, { headers: {} })).code, 401);
  assert.equal(
    (
      await mockCall(webhook, {
        headers: { "x-telegram-bot-api-secret-token": "wrong-token" },
      })
    ).code,
    401,
  );
  assert.equal((await mockCall(webhook, { method: "GET" })).code, 405);

  delete process.env.SUPABASE_URL;
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  assert.equal((await mockCall(linkCode, { method: "GET" })).code, 503);
  assert.equal((await mockCall(linkCode, { method: "OPTIONS" })).code, 204);
});
