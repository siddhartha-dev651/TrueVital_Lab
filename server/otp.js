import { canMove, validDate } from "../src/lib/operations.js";
import { available } from "../src/lib/model.js";

async function verifySMS(phone, code) {
  const {
    TWILIO_ACCOUNT_SID: account,
    TWILIO_AUTH_TOKEN: secret,
    TWILIO_VERIFY_SERVICE_SID: service,
  } = process.env;
  if (!account || !secret || !service) return "unconfigured";
  const endpoint =
    "https://verify.twilio.com/v2/Services/" +
    encodeURIComponent(service) +
    (code ? "/VerificationCheck" : "/Verifications");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization:
        "Basic " + Buffer.from(account + ":" + secret).toString("base64"),
    },
    body: new URLSearchParams({
      To: "+91" + phone,
      ...(code ? { Code: code } : { Channel: "sms" }),
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) return "failed";
  return (await response.json()).status;
}
export async function patientAction(db, body, res) {
  const { action, id, code, date, slot, member = 0, labId } = body;
  const fail = (msg = "Invalid or expired OTP. Request a fresh code.") =>
    res.status(400).json({ error: msg });
  if (typeof id !== "string" || !/^[A-Z]{2,4}-[A-Z0-9-]{4,32}$/.test(id))
    return fail("Enter the full booking ID.");
  let query = db
    .from("bookings")
    .select(
      "id,lab_id,phone,mode,date,slot,status,report_pdf_path,reports,family,pin",
    )
    .eq("id", id);
  if (labId) query = query.eq("lab_id", labId);
  const { data: b, error } = await query.maybeSingle();
  if (error || !b) return fail("Check booking details.");
  if (action === "send_otp") {
    if (!canMove(b) && b.status !== "report_ready")
      return fail("Booking unavailable.");
    const state = await verifySMS(b.phone);
    if (state === "unconfigured")
      return res
        .status(503)
        .json({ error: "SMS setup pending. Contact lab reception." });
    return state === "pending"
      ? res.json({ sent: true })
      : fail("Could not send SMS. Please retry later.");
  }
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return fail();
  if (action === "reschedule") {
    if (
      !canMove(b) ||
      !validDate(date) ||
      !available(date, slot) ||
      (date === b.date && slot === b.slot)
    )
      return fail("Select a different upcoming time before collection.");
    if (b.pin && b.pin !== body.pin)
      return fail("Use the original collection PIN.");
    const pin = b.mode === "Home" ? b.pin || body.pin : null;
    if (b.mode === "Home" && !/^[1-9]\d{5}$/.test(pin))
      return fail("Enter the service PIN.");
    if ((await verifySMS(b.phone, code)) !== "approved") return fail();
    const result = await db
      .from("bookings")
      .update({ date, slot, pin, status: "confirmed", collector: null })
      .eq("id", id)
      .eq("date", b.date)
      .eq("slot", b.slot)
      .in("status", ["confirmed", "collector_assigned"])
      .select("id")
      .single();
    if (result.error)
      return fail("Slot or booking changed. Refresh and request a new OTP.");
    return res.json({ date, slot });
  }
  if (
    action !== "report" ||
    b.status !== "report_ready" ||
    !Number.isInteger(member) ||
    member < 0 ||
    member >= (b.family?.length || 1)
  )
    return fail("Report unavailable.");
  const path = b.family?.length ? b.reports?.[member] : b.report_pdf_path;
  if (!path || (await verifySMS(b.phone, code)) !== "approved") return fail();
  if (path === "demo") return res.json({ report: "demo" });
  const signed = await db.storage
    .from("reports")
    .createSignedUrl(path, 45, { download: id + ".pdf" });
  if (signed.error) throw signed.error;
  return res.json({ report: signed.data.signedUrl });
}
