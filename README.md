# TruVitals Diagnostics

React + Vite, Tailwind, Lucide, React Router, qrcode.react and Supabase. The public site is at `/` and staff tools at `/admin`.

## Local demo

Use Node 22.12+ and npm. From this directory run

```sh
npm ci
npm run dev
```

Open the URL Vite prints. No environment file is needed. For a phone on the same trusted Wi-Fi, run `npm run dev -- --host` and open the Network URL on the phone. GPS, camera and speech depend on browser permissions and may need HTTPS. Voice recognition may use the browser vendor's servers.

- Sign in with `admin@truvitals.in` and `admin123`. Switch between reception and collector in the dashboard.
- In Track Sample use `TV-DEMO-101` and click Send OTP to see a five-minute demo code for the non-clinical PDF or `TV-DEMO-102` for Sample Collected.
- Try Quick Booking with “Ramesh Verma 42M 9876543210 CBC aur LFT kal subah 8 baje ghar se sample”. Check the draft and add the address.
- Without `VITE_SUPABASE_URL`, browser localStorage holds demo data and base64 files. Tabs on the same origin share updates. Devices and origins are independent. Storage is limited and unencrypted. Use fictional data only. Clear this site's storage to reset.
- The tray initializes each member’s test list. You can edit it at checkout. Optional family profiles save names, ages and genders in the current browser. Each member gets a separate QR sample label and PDF. All member uploads must be complete before download. Collection costs ₹100 below ₹500 before discounts, free otherwise. Two members save 10% and three to five save 15%, rounded to rupees. Revenue uses the payment date in IST. A prescription starts unpriced until reception verifies tests and schedules a slot. For home collection try PIN 452001, 452010 or 452016. Edit areas and daily slot limits in Settings. Track Sample supports OTP rescheduling before collection. A move releases the old slot and clears collector assignment.

## Connected setup

1. In a new Supabase project run [supabase_schema.sql](./supabase_schema.sql) in the SQL editor. It provisions RLS, private `prescriptions` (400 KB JPEG) and `reports` (10 MiB PDF) buckets, stock adjustment, Realtime publication membership where available and seeds. Omit the optional demo booking INSERT for live use. Replace sample clinics, stock levels and business details before launch.
2. Disable public sign-ups. Create staff users in Auth. As the project owner, run the following for each approved staff UUID and have them sign in again. Use `staff` for admins, `reception` for bookings and billing, `lab` for receipt and PDF uploads, and `collector` for assigned visits. Enter the collector’s sign-in email in the booking. Local role demos use reception, lab or collector at truvitals.in with the demo password. Print QR codes from Sample labels. Use Scanner to scan or type the label, then confirm receipt. Admins can review Audit and add batches under Inventory. Loose stock is separate from batch quantities. Expired batches are excluded and alerts start 30 days before expiry.

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"staff"}'::jsonb
where id = '<approved-staff-uuid>'::uuid;
```

3. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (public publishable or anon key) and server-only `SUPABASE_SERVICE_ROLE_KEY`. Restart Vite. A configured URL never silently switches to demo mode.
4. In Settings replace the **example** WhatsApp number and UPI ID. Test the payee and number before sharing. WhatsApp opens drafts. The QR initiates payment in a UPI app. Staff verify payment manually. Use the browser print dialog to select A4 or receipt paper.

The Vite dev/preview middleware and Vercel functions serve `/api/patient` and `/api/ai`. A static-only host cannot serve connected bookings. The patient API recalculates totals, uploads photos and restricts tracking fields. Phone searches mask booking IDs. Keep the full ID private. For connected OTP delivery set server-only TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SERVICE_SID for a six-digit Twilio Verify SMS service. PDF access and rescheduling require the full ID and an OTP on the registered mobile. The server checks the code with Verify before issuing a 45-second signed PDF URL or moving an eligible appointment. The demo code is available only in browser-local mode. No report data goes to Gemini. See [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) and [private storage](https://supabase.com/docs/guides/storage/security/access-control).

## Optional Gemini

Set server-only `GEMINI_API_KEY`. The requested `GEMINI_MODEL=gemini-2.5-flash` can be overridden. Google documents automatic model routing in its [deprecation schedule](https://ai.google.dev/gemini-api/docs/deprecations). Search and reception fall back to catalog matching and fixed replies. Staff notes fall back to a local parser. Live staff drafting and prescription extraction require verified Supabase staff access. Extraction uses only the booking's stored prescription photo and always requires verification. Without Vision, select tests manually. Obtain consent and review data-processing terms before enabling external services with patient information.

## Build and deploy

```sh
npm test
npm run build
npm run preview
```

For local-mode Chrome tests with no Supabase or Gemini environment set, run `npm run test:e2e`. This builds and serves an isolated preview on port 4195. Set `PW_CHANNEL=msedge` to use installed Edge. The SQL test uses PGlite with minimal Auth and Storage stubs. Run `node scripts/seed.js` to regenerate the SQL seed section after changing defaults.

Import the project directory into Vercel, select Vite, build with `npm run build`, publish `dist` and set the same environment variables before deploying. Never put service or Gemini keys in VITE variables. Redeploy after changes. Complete a staging test of sign-in, storage, tracking, QR payee, WhatsApp and realtime updates. The API throttle is per warm instance. Before real use, configure shared rate limiting, review access and file retention, test SMS delivery, and validate the lab's service claims and preparation instructions. Do not publish a local demo as a live patient service.
