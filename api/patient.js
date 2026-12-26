import { patientAction } from "../server/otp.js";
import { permit, serverDB, activeCatalog } from "../server/common.js";
import { notifyLabTelegramBooking } from "../server/telegram.js";
import { makeBooking, mobile, uid } from "../src/lib/model.js";
export default async function handler(req, res) {
  const { action, input, query, pin, date, labId } = req.body || {};
  if (
    !permit(
      req,
      res,
      ["send_otp", "report", "reschedule"].includes(action) ? "otp" : "booking",
      ["send_otp", "report", "reschedule"].includes(action) ? 8 : 80,
    )
  )
    return;
  const db = serverDB();
  if (!db)
    return res.status(503).json({ error: "Lab service is not configured." });
  const fail = () =>
    res.status(400).json({ error: "Check booking details or report status." });
  try {
    if (action === "slots") {
      if (
        !labId ||
        typeof pin !== "string" ||
        !/^\d{6}$/.test(pin) ||
        typeof date !== "string"
      )
        return fail();
      const { data, error } = await db.rpc("slot_counts", {
        target_lab_id: labId,
        area: pin,
        day_of: date,
      });
      if (error || !data)
        return res.status(400).json({
          error: "Home collection unavailable for this PIN. Try a lab visit.",
        });
      return res.json(data);
    }
    if (action === "book") {
      if (!labId) return fail();
      const { data: lab, error: labErr } = await db
        .from("labs")
        .select("id,lab_name,home_fee_free_above,home_fee_amount,is_active")
        .eq("id", labId)
        .eq("is_active", true)
        .maybeSingle();
      if (labErr || !lab)
        return res.status(404).json({ error: "Lab not found or inactive." });
      const tests = await activeCatalog(db, lab.id);
      let booking;
      try {
        booking = makeBooking(input, tests, {
          lab_id: lab.id,
          home_fee_free_above: lab.home_fee_free_above,
          home_fee_amount: lab.home_fee_amount,
        });
      } catch (e) {
        return res.status(400).json({
          error: e instanceof TypeError ? "Invalid booking." : e.message,
        });
      }
      if (booking.prescription_path) {
        const image = Buffer.from(
          booking.prescription_path.split(",")[1],
          "base64",
        );
        if (image.length > 400000) return fail();
        booking.prescription_path = lab.id + "/" + uid() + ".jpg";
        const { error } = await db.storage
          .from("prescriptions")
          .upload(booking.prescription_path, image, {
            contentType: "image/jpeg",
          });
        if (error) throw error;
      }
      delete booking.prescription;
      delete booking.report;
      const { error } = await db.from("bookings").insert(booking);
      if (error) {
        if (booking.prescription_path)
          await db.storage
            .from("prescriptions")
            .remove([booking.prescription_path]);
        if (error.code === "P0001")
          return res.status(409).json({
            error: "Slot full or PIN unavailable. Select another time.",
          });
        throw error;
      }
      // Non-blocking instant Telegram staff alert (never fails customer booking)
      try {
        await notifyLabTelegramBooking(db, booking, lab);
      } catch {
        /* ignore Telegram errors */
      }
      return res.status(201).json(booking);
    }
    if (
      action === "track" &&
      typeof query === "string" &&
      (mobile.test(query) || /^[A-Z]{2,4}-[A-Z0-9-]{4,32}$/.test(query))
    ) {
      let q = db
        .from("bookings")
        .select("id,booking_code,date,slot,status,mode,pin,family")
        .eq(mobile.test(query) ? "phone" : "id", query)
        .order("created_at", { ascending: false })
        .limit(50);
      if (labId) q = q.eq("lab_id", labId);
      const { data, error } = await q;
      if (error) throw error;
      data.forEach((b) => {
        b.count = b.family?.length || 1;
        delete b.family;
        if (mobile.test(query)) delete b.pin;
      });
      // A phone search must not disclose the full ID that unlocks a private file.
      if (mobile.test(query))
        data.forEach((b) => {
          b.id = "…" + b.id.slice(-4);
          b.masked = true;
        });
      return res.status(200).json(data);
    }
    if (["send_otp", "report", "reschedule"].includes(action))
      return await patientAction(db, req.body, res);
    return fail();
  } catch {
    return res
      .status(500)
      .json({ error: "Lab service unavailable. Check setup or try again." });
  }
}
