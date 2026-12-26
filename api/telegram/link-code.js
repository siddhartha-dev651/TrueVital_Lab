import { applyCors, checkRateLimit, serverDB } from "../../server/common.js";
import {
  generateLinkCode,
  getBotUsername,
  resolveUserLabRole,
} from "../../server/telegram.js";

function parseQueryLabId(req) {
  if (req.query?.labId) return String(req.query.labId).trim();
  try {
    return new URL(req.url || "", "http://localhost").searchParams
      .get("labId")
      ?.trim();
  } catch {
    return "";
  }
}

function parseQueryLinkId(req) {
  if (req.query?.linkId) return String(req.query.linkId).trim();
  try {
    return new URL(req.url || "", "http://localhost").searchParams
      .get("linkId")
      ?.trim();
  } catch {
    return "";
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  applyCors(req, res);

  if (req.method === "OPTIONS") {
    return res.status(204).end ? res.status(204).end() : res.status(204).json({});
  }
  if (!["GET", "POST", "DELETE"].includes(req.method)) {
    return res.status(405).json({ error: "Method not allowed." });
  }
  if (!checkRateLimit(req, res, "tg_link", 30)) return;

  const db = serverDB();
  if (!db) {
    return res.status(503).json({
      ok: false,
      configured: false,
      fallback: "local_demo",
      error: "Supabase server credentials are not configured.",
    });
  }

  const authHeader = req.headers?.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required." });
  }
  const { data: userData, error: authErr } = await db.auth.getUser(
    authHeader.slice(7),
  );
  if (authErr || !userData?.user) {
    return res.status(401).json({ error: "Invalid or expired session token." });
  }
  const user = userData.user;
  const requestedLabId =
    req.body?.labId || parseQueryLabId(req) || undefined;
  const membership = await resolveUserLabRole(db, user.id, requestedLabId);
  if (!membership) {
    return res.status(403).json({ error: "Lab membership required." });
  }
  const labId = membership.lab_id;

  try {
    // GET: list active Telegram links for caller's lab
    if (req.method === "GET") {
      const { data: links, error } = await db
        .from("staff_telegram_links")
        .select(
          "id,telegram_user_id,telegram_username,telegram_first_name,user_id,lab_id,role,is_active,linked_at",
        )
        .eq("lab_id", labId)
        .eq("is_active", true)
        .order("linked_at", { ascending: false });
      if (error) throw error;
      return res.status(200).json({
        ok: true,
        labId,
        role: membership.role,
        botUsername: getBotUsername(),
        links: links || [],
      });
    }

    // DELETE (or POST with action: "disconnect"): deactivate a Telegram link
    const action = req.body?.action;
    if (req.method === "DELETE" || action === "disconnect") {
      const linkId = String(req.body?.linkId || parseQueryLinkId(req) || "").trim();
      if (!linkId) {
        return res.status(400).json({ error: "linkId is required." });
      }
      const { data: existing, error: fetchErr } = await db
        .from("staff_telegram_links")
        .select("id,lab_id,user_id,is_active")
        .eq("id", linkId)
        .eq("lab_id", labId)
        .maybeSingle();
      if (fetchErr || !existing) {
        return res.status(404).json({ error: "Linked Telegram account not found." });
      }
      if (membership.role !== "owner" && existing.user_id !== user.id) {
        return res.status(403).json({
          error: "Only the lab owner or the linked staff member can disconnect this account.",
        });
      }
      const { error: updErr } = await db
        .from("staff_telegram_links")
        .update({ is_active: false })
        .eq("id", linkId)
        .eq("lab_id", labId);
      if (updErr) throw updErr;
      return res.status(200).json({ ok: true, disconnectedId: linkId });
    }

    // POST: generate a one-time 10-minute link code (TVL-XXXX)
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    // Expire older unused codes for this user/lab
    await db
      .from("telegram_link_codes")
      .update({ expires_at: nowIso })
      .eq("user_id", user.id)
      .eq("lab_id", labId)
      .is("used_at", null)
      .gt("expires_at", nowIso);

    let inserted = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateLinkCode();
      const { data, error } = await db
        .from("telegram_link_codes")
        .insert({
          code,
          user_id: user.id,
          lab_id: labId,
          role: membership.role,
          expires_at: expiresAt,
        })
        .select("code,expires_at")
        .single();
      if (!error && data) {
        inserted = data;
        break;
      }
      if (error?.code !== "23505") throw error;
    }

    if (!inserted) {
      throw Error("Could not generate unique link code.");
    }

    return res.status(201).json({
      ok: true,
      code: inserted.code,
      expiresAt: inserted.expires_at,
      botUsername: getBotUsername(),
    });
  } catch {
    return res
      .status(500)
      .json({ error: "Could not process Telegram link request." });
  }
}
