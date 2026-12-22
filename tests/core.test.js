import { test } from "node:test";
import assert from "node:assert/strict";
import {
  catalog,
  makeBooking,
  summary,
  slots,
  today,
} from "../src/lib/model.js";
import { parseNotes, reception, findTests, refuse } from "../src/lib/finder.js";
import ai from "../api/ai.js";
import patient from "../api/patient.js";
import reportAccess from "../api/report-access.js";
import uploadPrescription from "../api/upload-prescription.js";
test("family pricing, collection thresholds and input validation", () => {
  const items = catalog.slice(0, 1);
  assert.equal(summary(items, 1, "Home").total, 350);
  assert.equal(summary(items, 1, "Lab").total, 250);
  assert.equal(summary(items, 2, "Home").total, 450);
  assert.equal(summary(items, 4, "Home").total, 850);
  const input = {
    name: "Sample Patient",
    age: 28,
    gender: "Female",
    phone: "9988776655",
    mode: "Home",
    members: 1,
    address: "Test Road",
    pin: "452001",
    date: today(1),
    slot: slots[0],
    payment: "UPI",
    ids: ["cbc"],
    total: 350,
  };
  const booking = makeBooking(
    { ...input, paid: true, status: "report_ready" },
    catalog,
  );
  assert.equal(booking.paid, false);
  assert.equal(booking.status, "confirmed");
  for (const override of [
    { ids: ["unknown"] },
    { total: 5 },
    { members: 6 },
    { phone: "1234567890" },
    { date: today(-1) },
    { ids: ["cbc", "cbc"] },
  ])
    assert.throws(() => makeBooking({ ...input, ...override }, catalog));
});
test("English and Hindi search, boilerplate-only replies and staff parser", () => {
  for (const query of [
    "khoon",
    "sugar",
    "thyroid",
    "bukhar",
    "liver",
    "pet",
    "खून",
    "बुखार",
  ])
    assert.ok(findTests(query, catalog).length);
  for (const query of [
    "interpret report",
    "fever and pain",
    "diagnose me",
    "sugar level",
  ])
    assert.equal(reception(query, catalog), refuse);
  const draft = parseNotes(
    "Ramesh Verma 42M 9876543210 CBC aur LFT kal subah 8 baje ghar se sample",
    catalog,
  );
  assert.deepEqual(draft.ids, ["cbc", "lft"]);
  assert.equal(draft.slot, slots[1]);
  // Lab-specific home collection fee rules
  const cityCareRules = { home_fee_free_above: 700, home_fee_amount: 80 };
  assert.equal(summary(catalog.slice(0, 1), 1, "Home", cityCareRules).fee, 80);
  assert.equal(summary(catalog.slice(0, 1), 3, "Home", cityCareRules).fee, 0);
  assert.match(
    reception("home collection", catalog, undefined, cityCareRules),
    /₹700.*₹80/,
  );
});
function call(handler, body, ip = "test", extra = {}) {
  const headers = {};
  const response = {
    headers,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    status(code) {
      this.code = code;
      return this;
    },
    end() {
      return { code: this.code || 200, headers };
    },
    json(data) {
      return { data, code: this.code || 200, headers };
    },
  };
  return handler(
    {
      method: extra.method || "POST",
      body,
      headers: {
        "content-type": "application/json",
        ...(extra.headers || {}),
      },
      socket: { remoteAddress: ip },
    },
    response,
  ).then((result) => result || response);
}
test("API rejects unauthorized vision requests and rate limits missing-key calls", async () => {
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.SUPABASE_URL;
  delete process.env.GEMINI_API_KEY;
  assert.equal(
    (await call(ai, { action: "prescription_extract", text: "" })).code,
    403,
  );
  assert.equal((await call(patient, { action: "track" })).code, 503);
  for (let i = 0; i < 16; i++)
    assert.equal(
      (await call(ai, { action: "smart_search", text: "cbc" }, "rate")).code,
      i < 15 ? 503 : 429,
    );
});
test("CORS preflight, report-access fallback, and prescription upload validation", async () => {
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  // OPTIONS preflight allows Capacitor Android origin
  const preflight = await call(ai, {}, "cors", {
    method: "OPTIONS",
    headers: { origin: "capacitor://localhost" },
  });
  assert.equal(preflight.code, 204);
  assert.equal(
    preflight.headers["access-control-allow-origin"],
    "capacitor://localhost",
  );
  // Disallowed origin is not reflected
  const deniedCors = await call(ai, {}, "cors", {
    method: "OPTIONS",
    headers: { origin: "https://evil.example.com" },
  });
  assert.equal(deniedCors.headers["access-control-allow-origin"], undefined);
  // report-access returns structured local_demo fallback when unconfigured
  const rep = await call(
    reportAccess,
    {
      labSlug: "truvitals-demo",
      bookingCode: "TV-DEMO-101",
      phoneLast4: "3210",
    },
    "rep-test",
  );
  assert.equal(rep.code, 503);
  assert.equal(rep.data.fallback, "local_demo");
  // report-access validates phoneLast4
  const badRep = await call(
    reportAccess,
    {
      labSlug: "truvitals-demo",
      bookingCode: "TV-DEMO-101",
      phoneLast4: "12",
    },
    "rep-test-2",
  );
  assert.equal(badRep.code, 400);
  // upload-prescription rejects non-JPEG data
  const badRx = await call(
    uploadPrescription,
    {
      labSlug: "truvitals-demo",
      bookingCode: "TV-2026-TEST",
      imageDataUrl: "data:text/plain;base64,SGVsbG8=",
    },
    "rx-test",
  );
  assert.equal(badRx.code, 400);
  // upload-prescription returns structured local_preview fallback when unconfigured
  const validTinyJpeg = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/";
  const okRx = await call(
    uploadPrescription,
    {
      labSlug: "truvitals-demo",
      bookingCode: "TV-2026-TEST",
      imageDataUrl: validTinyJpeg,
    },
    "rx-test-2",
  );
  assert.equal(okRx.code, 503);
  assert.equal(okRx.data.fallback, "local_preview");
});
