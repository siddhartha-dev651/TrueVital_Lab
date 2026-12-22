import { permit, serverDB } from "../server/common.js";

const MAX_BYTES = 400000;
const JPEG_DATA_URL = /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/;

export default async function handler(req, res) {
  if (!permit(req, res, "rx_upload", 20)) return;

  const { labId, labSlug, bookingCode, imageDataUrl } = req.body || {};
  const cleanCode = String(bookingCode || "")
    .trim()
    .toUpperCase();
  const cleanSlug = String(labSlug || "")
    .trim()
    .toLowerCase();

  if (
    (!labId && !cleanSlug) ||
    !/^[A-Z0-9-]{4,40}$/.test(cleanCode) ||
    typeof imageDataUrl !== "string" ||
    imageDataUrl.length > 546160 ||
    !JPEG_DATA_URL.test(imageDataUrl)
  ) {
    return res.status(400).json({
      ok: false,
      error: "Provide a valid lab, booking code, and compressed JPEG image (max 400 KB).",
    });
  }

  const image = Buffer.from(imageDataUrl.split(",")[1], "base64");
  if (!image.length || image.length > MAX_BYTES) {
    return res.status(400).json({
      ok: false,
      error: "Compressed prescription image must be 400 KB or smaller.",
    });
  }

  const db = serverDB();
  if (!db) {
    return res.status(503).json({
      ok: false,
      configured: false,
      fallback: "local_preview",
      error:
        "Prescription storage is not configured locally. Using local preview.",
    });
  }

  try {
    let labQuery = db
      .from("labs")
      .select("id,slug,is_active")
      .eq("is_active", true);
    labQuery = labId ? labQuery.eq("id", labId) : labQuery.eq("slug", cleanSlug);
    const { data: lab, error: labError } = await labQuery.maybeSingle();

    if (labError || !lab) {
      return res.status(404).json({
        ok: false,
        error: "Active lab not found.",
      });
    }

    const storagePath = `${lab.id}/${cleanCode}.jpg`;
    const { error: uploadError } = await db.storage
      .from("prescriptions")
      .upload(storagePath, image, {
        contentType: "image/jpeg",
        upsert: false,
      });

    if (uploadError) {
      if (uploadError.statusCode === "409" || /exist/i.test(uploadError.message || "")) {
        return res.status(409).json({
          ok: false,
          error: "A prescription file already exists for this booking code.",
        });
      }
      throw uploadError;
    }

    return res.status(201).json({
      ok: true,
      labId: lab.id,
      path: storagePath,
      bytes: image.length,
    });
  } catch {
    return res.status(500).json({
      ok: false,
      error: "Could not upload prescription. Please retry.",
    });
  }
}
