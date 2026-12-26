import { timingSafeEqual } from "node:crypto";
import { serverDB } from "../../server/common.js";
import {
  CALLBACK_STATUS_MAP,
  STATUS_LABELS,
  answerTelegramCallback,
  editTelegramMessage,
  escHtml,
  formatINR,
  istTodayBoundsIso,
  sendTelegramMessage,
} from "../../server/telegram.js";

function validSecret(req) {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET || "";
  const received = String(
    req.headers?.["x-telegram-bot-api-secret-token"] || "",
  );
  if (!expected || !received) return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(received, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

const actorLabel = (from) =>
  from?.first_name
    ? from.first_name + (from.username ? ` (@${from.username})` : "")
    : from?.username
      ? `@${from.username}`
      : `User ${from?.id || ""}`;

async function handleLinkCommand(db, message, codeArg) {
  const code = String(codeArg || "")
    .trim()
    .toUpperCase();
  const chatId = message.chat.id;
  const from = message.from || {};

  if (!/^TVL-[A-Z0-9]{4,8}$/.test(code)) {
    return sendTelegramMessage(
      chatId,
      "Invalid format. Please send <code>/link TVL-1234</code> using the code generated in the TrueVital Admin Portal.",
    );
  }

  const nowIso = new Date().toISOString();
  const { data: row, error } = await db
    .from("telegram_link_codes")
    .select("id,code,user_id,lab_id,role,expires_at,used_at")
    .eq("code", code)
    .is("used_at", null)
    .gt("expires_at", nowIso)
    .maybeSingle();

  if (error || !row) {
    return sendTelegramMessage(
      chatId,
      "Code invalid, expired, or already used. Generate a fresh code in the Admin Portal and try again.",
    );
  }

  const { data: lab } = await db
    .from("labs")
    .select("id,lab_name,is_active")
    .eq("id", row.lab_id)
    .maybeSingle();

  if (!lab || !lab.is_active) {
    return sendTelegramMessage(
      chatId,
      "Target lab is inactive or not found. Contact your lab owner.",
    );
  }

  const { error: upsertErr } = await db.from("staff_telegram_links").upsert(
    {
      telegram_user_id: from.id,
      telegram_chat_id: chatId,
      telegram_username: from.username || null,
      telegram_first_name: from.first_name || null,
      user_id: row.user_id,
      lab_id: row.lab_id,
      role: row.role,
      is_active: true,
      linked_at: nowIso,
    },
    { onConflict: "telegram_user_id" },
  );
  if (upsertErr) throw upsertErr;

  await db
    .from("telegram_link_codes")
    .update({ used_at: nowIso })
    .eq("id", row.id);

  return sendTelegramMessage(
    chatId,
    [
      "<b>Telegram Linked!</b>",
      `Lab: <b>${escHtml(lab.lab_name)}</b>`,
      `Role: <b>${escHtml(row.role)}</b>`,
      "",
      "Commands: /today · /pending · /help",
      "You will now receive instant new-booking alerts for this lab.",
    ].join("\n"),
  );
}

async function handleTodayCommand(db, chatId, link) {
  const { day, startIso, endIso } = istTodayBoundsIso();
  const { data: rows, error } = await db
    .from("bookings")
    .select("id,status,total,paid,created_at")
    .eq("lab_id", link.lab_id)
    .gte("created_at", startIso)
    .lte("created_at", endIso);

  if (error) throw error;
  const list = rows || [];
  const totalCount = list.length;
  const completedCount = list.filter((b) =>
    ["sample_collected", "lab_testing", "report_ready"].includes(b.status),
  ).length;
  const reportReadyCount = list.filter((b) => b.status === "report_ready").length;
  const pendingCount = list.filter((b) =>
    ["confirmed", "collector_assigned"].includes(b.status),
  ).length;
  const totalAmount = list.reduce((sum, b) => sum + Number(b.total || 0), 0);

  return sendTelegramMessage(
    chatId,
    [
      `<b>Today's Summary (${escHtml(day)} IST)</b>`,
      `Total Bookings: <b>${totalCount}</b>`,
      `Pending Collection: <b>${pendingCount}</b>`,
      `Collected / Testing / Ready: <b>${completedCount}</b> (${reportReadyCount} Report Ready)`,
      `Total Amount: <b>${escHtml(formatINR(totalAmount))}</b>`,
    ].join("\n"),
  );
}

async function handlePendingCommand(db, chatId, link) {
  const { data: rows, error } = await db
    .from("bookings")
    .select("id,booking_code,name,phone,items,status,total,mode,prescription_path")
    .eq("lab_id", link.lab_id)
    .in("status", ["confirmed", "collector_assigned", "sample_collected", "lab_testing"])
    .order("created_at", { ascending: false })
    .limit(10);

  if (error) throw error;
  if (!rows?.length) {
    return sendTelegramMessage(chatId, "No pending bookings right now.");
  }

  const lines = rows.map((b, i) => {
    const tests = Array.isArray(b.items) && b.items.length
      ? b.items.map((t) => t.name).join(", ")
      : b.prescription_path
        ? "Prescription uploaded"
        : "Pending review";
    const statusText = STATUS_LABELS[b.status] || b.status;
    return [
      `<b>${i + 1}. ${escHtml(b.name)}</b> (<code>${escHtml(b.booking_code || b.id)}</code>)`,
      `   Phone: ${escHtml(b.phone)} · ${escHtml(b.mode)}`,
      `   Tests: ${escHtml(tests)}`,
      `   Status: ${escHtml(statusText)} · <b>${escHtml(formatINR(b.total))}</b>`,
    ].join("\n");
  });

  return sendTelegramMessage(
    chatId,
    `<b>Pending Bookings (${rows.length})</b>\n\n` + lines.join("\n\n"),
  );
}

async function handleCallback(db, callbackQuery) {
  const cbId = callbackQuery.id;
  const from = callbackQuery.from || {};
  const data = String(callbackQuery.data || "");
  const message = callbackQuery.message;

  const { data: link } = await db
    .from("staff_telegram_links")
    .select("id,lab_id,role,user_id,is_active")
    .eq("telegram_user_id", from.id)
    .eq("is_active", true)
    .maybeSingle();

  if (!link) {
    return answerTelegramCallback(
      cbId,
      "Unauthorized. Link your Telegram from the Admin Portal first.",
      true,
    );
  }

  const split = data.indexOf(":");
  const action = split > 0 ? data.slice(0, split) : "";
  const bookingId = split > 0 ? data.slice(split + 1) : "";
  const nextStatus = CALLBACK_STATUS_MAP[action];

  if (!nextStatus || !bookingId) {
    return answerTelegramCallback(cbId, "Unknown action.", true);
  }

  // Strictly scope lookup to the clicker's linked lab_id
  const { data: booking, error: fetchErr } = await db
    .from("bookings")
    .select("id,lab_id,booking_code,name,status,report_pdf_path")
    .eq("id", bookingId)
    .eq("lab_id", link.lab_id)
    .maybeSingle();

  if (fetchErr || !booking) {
    return answerTelegramCallback(
      cbId,
      "Booking not found in your lab.",
      true,
    );
  }

  // Respect DB constraint: status <> 'report_ready' or report_pdf_path is not null
  if (nextStatus === "report_ready" && !booking.report_pdf_path) {
    return answerTelegramCallback(
      cbId,
      "Upload the Report PDF in Admin Portal first before marking Report Ready.",
      true,
    );
  }

  const { error: updErr } = await db
    .from("bookings")
    .update({ status: nextStatus })
    .eq("id", booking.id)
    .eq("lab_id", link.lab_id);

  if (updErr) {
    return answerTelegramCallback(cbId, "Could not update status.", true);
  }

  const statusText = STATUS_LABELS[nextStatus] || nextStatus;
  await answerTelegramCallback(cbId, `Updated: ${statusText}`);

  if (message?.chat?.id && message?.message_id) {
    const baseText = String(message.text || "")
      .replace(/\n\nUpdated to:[\s\S]*$/, "");
    const updatedText = [
      escHtml(baseText),
      "",
      `<b>Updated to: ${escHtml(statusText)}</b>`,
      `By: ${escHtml(actorLabel(from))}`,
    ].join("\n");
    await editTelegramMessage(message.chat.id, message.message_id, updatedText, {
      reply_markup:
        nextStatus === "report_ready"
          ? { inline_keyboard: [] }
          : {
              inline_keyboard: [
                [
                  { text: "Confirm", callback_data: `confirm:${booking.id}` },
                  { text: "Collected", callback_data: `collected:${booking.id}` },
                  { text: "Done", callback_data: `done:${booking.id}` },
                ],
              ],
            },
    });
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");

  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST required." });
  }
  if (!validSecret(req)) {
    return res.status(401).json({ error: "Unauthorized webhook secret." });
  }

  const db = serverDB();
  if (!db) {
    return res.status(503).json({ error: "Server database not configured." });
  }

  const update = req.body || {};
  try {
    if (update.callback_query) {
      await handleCallback(db, update.callback_query);
      return res.status(200).json({ ok: true });
    }

    const message = update.message;
    if (!message?.chat?.id || !message?.from?.id) {
      return res.status(200).json({ ok: true });
    }

    const chatId = message.chat.id;
    const rawText = String(message.text || "").trim();
    const [rawCmd, ...rest] = rawText.split(/\s+/);
    const cmd = rawCmd.toLowerCase().split("@")[0];

    if (cmd === "/start" || cmd === "/help") {
      await sendTelegramMessage(
        chatId,
        [
          "<b>TrueVital Lab · Staff Alerts Bot</b>",
          "Namaste! Yeh bot sirf Lab Owners aur Staff ke internal alerts ke liye hai.",
          "",
          "<b>Kaise link karein:</b>",
          "1. TrueVital Admin Portal → <b>Settings → Telegram Alerts</b> kholein.",
          "2. <b>Generate Connect Code</b> dabayein (10 min valid).",
          "3. Yahan bhejein: <code>/link TVL-1234</code>",
          "",
          "<b>Commands:</b>",
          "/today — Aaj ki bookings &amp; total amount",
          "/pending — Up to 10 pending bookings",
          "/myid — Your Telegram user_id &amp; chat_id",
        ].join("\n"),
      );
      return res.status(200).json({ ok: true });
    }

    if (cmd === "/myid") {
      await sendTelegramMessage(
        chatId,
        `Your Telegram IDs:\n<code>user_id</code>: <code>${escHtml(message.from.id)}</code>\n<code>chat_id</code>: <code>${escHtml(chatId)}</code>`,
      );
      return res.status(200).json({ ok: true });
    }

    if (cmd === "/link") {
      await handleLinkCommand(db, message, rest[0]);
      return res.status(200).json({ ok: true });
    }

    // Operational commands require an active staff link scoped to a lab
    if (cmd === "/today" || cmd === "/pending") {
      const { data: link } = await db
        .from("staff_telegram_links")
        .select("id,lab_id,role,user_id,is_active")
        .eq("telegram_user_id", message.from.id)
        .eq("is_active", true)
        .maybeSingle();

      if (!link) {
        await sendTelegramMessage(
          chatId,
          "Unauthorized. Please link your Telegram account via the TrueVital Admin Portal first (send <code>/link TVL-XXXX</code>).",
        );
        return res.status(200).json({ ok: true });
      }

      if (cmd === "/today") await handleTodayCommand(db, chatId, link);
      else await handlePendingCommand(db, chatId, link);
      return res.status(200).json({ ok: true });
    }

    return res.status(200).json({ ok: true });
  } catch {
    return res.status(200).json({ ok: true });
  }
}
