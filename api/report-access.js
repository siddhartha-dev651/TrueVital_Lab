import { permit, serverDB } from "../server/common.js";

const SIGNED_URL_TTL_SECONDS = 300; // 5 minutes

export default async function handler(req, res) {
  if (!permit(req, res, "report_access", 15)) return;

  const { labSlug, bookingCode, phoneLast4, member = 0 } = req.body || {};
  const cleanSlug = String(labSlug || "")
    .trim()
    .toLowerCase();
  const cleanCode = String(bookingCode || "")
    .trim()
    .toUpperCase();
  const cleanLast4 = String(phoneLast4 || "").trim();

  if (
    !/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(cleanSlug) ||
    !/^[A-Z0-9-]{4,40}$/.test(cleanCode) ||
    !/^\d{4}$/.test(cleanLast4) ||
    !Number.isInteger(member) ||
    member < 0 ||
    member > 10
  ) {
    return res.status(400).json({
      ok: false,
      error: "Provide a valid lab, booking code, and last 4 mobile digits.",
    });
  }

  const db = serverDB();
  if (!db) {
    return res.status(503).json({
      ok: false,
      configured: false,
      fallback: "local_demo",
      error:
        "Supabase server credentials are not configured locally. Use local demo PDF download.",
    });
  }

  try {
    const { data: lab, error: labError } = await db
      .from("labs")
      .select("id,slug,lab_name,is_active")
      .eq("slug", cleanSlug)
      .eq("is_active", true)
      .maybeSingle();

    if (labError || !lab) {
      return res.status(404).json({
        ok: false,
        error: "Matching report not found.",
      });
    }

    // Match booking strictly inside this active lab.
    const { data: booking, error: bookingError } = await db
      .from("bookings")
      .select(
        "id,booking_code,phone,status,report_pdf_path,reports,family",
      )
      .eq("lab_id", lab.id)
      .or(`booking_code.eq.${cleanCode},id.eq.${cleanCode}`)
      .maybeSingle();

    if (
      bookingError ||
      !booking ||
      String(booking.phone || "").slice(-4) !== cleanLast4
    ) {
      return res.status(404).json({
        ok: false,
        error: "Matching booking not found. Check your booking code and last 4 digits.",
      });
    }

    const memberCount = Array.isArray(booking.family) && booking.family.length
      ? booking.family.length
      : 1;
    if (booking.status !== "report_ready" || member >= memberCount) {
      return res.status(404).json({
        ok: false,
        error: "Report PDF is not ready yet.",
      });
    }

    const pdfPath =
      memberCount > 1
        ? booking.reports?.[member]
        : booking.report_pdf_path || booking.reports?.[0];

    if (!pdfPath) {
      return res.status(404).json({
        ok: false,
        error: "Report PDF is not uploaded yet.",
      });
    }

    const fileName =
      (booking.booking_code || booking.id) +
      (member ? "-" + (member + 1) : "") +
      ".pdf";

    if (pdfPath === "demo") {
      return res.status(200).json({
        ok: true,
        mode: "demo",
        report: "demo",
        fileName,
        labName: lab.lab_name,
      });
    }

    const { data: signed, error: signError } = await db.storage
      .from("reports")
      .createSignedUrl(pdfPath, SIGNED_URL_TTL_SECONDS, {
        download: fileName,
      });

    if (signError || !signed?.signedUrl) {
      throw signError || Error("Could not sign report URL.");
    }

    return res.status(200).json({
      ok: true,
      signedUrl: signed.signedUrl,
      expiresIn: SIGNED_URL_TTL_SECONDS,
      fileName,
      labName: lab.lab_name,
    });
  } catch {
    return res.status(500).json({
      ok: false,
      error: "Could not generate secure report link. Please retry.",
    });
  }
}
