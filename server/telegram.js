import { randomInt } from "node:crypto";

export const STATUS_LABELS = {
  confirmed: "Booking Confirmed",
  collector_assigned: "Collector Assigned",
  sample_collected: "Sample Collected",
  lab_testing: "Lab Testing",
  report_ready: "Report Ready",
};

export const CALLBACK_STATUS_MAP = {
  confirm: "confirmed",
  collected: "sample_collected",
  done: "report_ready",
};

export const escHtml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

export const formatINR = (amount) =>
  "₹" + Number(amount || 0).toLocaleString("en-IN");

export function generateLinkCode() {
  return "TVL-" + String(randomInt(1000, 10000));
}

export function getBotUsername() {
  return String(
    process.env.VITE_TELEGRAM_BOT_USERNAME ||
      process.env.TELEGRAM_BOT_USERNAME ||
      "",
  )
    .trim()
    .replace(/^@/, "");
}

export function istTodayDate() {
  return new Date(Date.now() + 19800000).toISOString().slice(0, 10);
}

export function istTodayBoundsIso() {
  const day = istTodayDate();
  return {
    day,
    startIso: new Date(day + "T00:00:00+05:30").toISOString(),
    endIso: new Date(day + "T23:59:59.999+05:30").toISOString(),
  };
}

export async function telegramApi(method, payload, timeoutMs = 5000) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { ok: false, skipped: true };
  const res = await fetch(
    `https://api.telegram.org/bot${encodeURIComponent(token)}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  const data = await res.json().catch(() => ({ ok: false }));
  return data;
}

export function sendTelegramMessage(chatId, text, extra = {}, timeoutMs = 5000) {
  return telegramApi(
    "sendMessage",
    {
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      ...extra,
    },
    timeoutMs,
  );
}

export function editTelegramMessage(
  chatId,
  messageId,
  text,
  extra = {},
  timeoutMs = 5000,
) {
  return telegramApi(
    "editMessageText",
    {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      ...extra,
    },
    timeoutMs,
  );
}

export function answerTelegramCallback(
  callbackQueryId,
  text,
  showAlert = false,
  timeoutMs = 4000,
) {
  return telegramApi(
    "answerCallbackQuery",
    {
      callback_query_id: callbackQueryId,
      text: String(text || "").slice(0, 190),
      show_alert: Boolean(showAlert),
    },
    timeoutMs,
  );
}

export function bookingInlineKeyboard(bookingId) {
  return {
    inline_keyboard: [
      [
        { text: "Confirm", callback_data: `confirm:${bookingId}` },
        { text: "Collected", callback_data: `collected:${bookingId}` },
        { text: "Done", callback_data: `done:${bookingId}` },
      ],
    ],
  };
}

export function formatBookingAlert(booking, labName = "TrueVital Lab") {
  const itemsList = Array.isArray(booking.items) && booking.items.length
    ? booking.items.map((t) => t.name + (t.qty > 1 ? ` ×${t.qty}` : "")).join(", ")
    : booking.prescription_path
      ? "Prescription uploaded (review needed)"
      : "No tests listed";

  const visitLine =
    booking.mode === "Home"
      ? `Home Visit${booking.address ? " — " + booking.address : ""}${booking.pin ? " (" + booking.pin + ")" : ""}`
      : "Lab Visit";

  const slotLine = booking.date
    ? `${booking.date}${booking.slot ? " · " + booking.slot : ""} IST`
    : "Schedule pending";

  const totalLine =
    !booking.items?.length && booking.prescription_path
      ? "Price pending"
      : `${formatINR(booking.total)} (${booking.payment || "Cash"}${booking.paid ? ", Paid" : ", Unpaid"})`;

  return [
    `<b>New Booking · ${escHtml(labName)}</b>`,
    `ID: <code>${escHtml(booking.booking_code || booking.id)}</code>`,
    `Patient: <b>${escHtml(booking.name)}</b>`,
    `Phone: ${escHtml(booking.phone)}`,
    `Tests: ${escHtml(itemsList)}`,
    `Visit: ${escHtml(visitLine)}`,
    `Slot: ${escHtml(slotLine)}`,
    `Amount: <b>${escHtml(totalLine)}</b>`,
    `Status: ${escHtml(STATUS_LABELS[booking.status] || booking.status)}`,
  ].join("\n");
}

export async function notifyLabTelegramBooking(db, booking, lab) {
  try {
    if (!process.env.TELEGRAM_BOT_TOKEN || !db || !lab?.id || !booking?.id) {
      return { sent: 0, skipped: true };
    }
    const { data: links, error } = await db
      .from("staff_telegram_links")
      .select("telegram_chat_id")
      .eq("lab_id", lab.id)
      .eq("is_active", true);

    if (error || !links?.length) return { sent: 0 };

    const text = formatBookingAlert(booking, lab.lab_name);
    const reply_markup = bookingInlineKeyboard(booking.id);
    const results = await Promise.allSettled(
      links.map((link) =>
        sendTelegramMessage(link.telegram_chat_id, text, { reply_markup }, 3500),
      ),
    );
    return {
      sent: results.filter((r) => r.status === "fulfilled" && r.value?.ok)
        .length,
    };
  } catch {
    return { sent: 0, failed: true };
  }
}

export async function resolveUserLabRole(db, userId, requestedLabId) {
  if (requestedLabId) {
    const { data: member } = await db
      .from("lab_members")
      .select("lab_id,role,display_name,is_active")
      .eq("user_id", userId)
      .eq("lab_id", requestedLabId)
      .eq("is_active", true)
      .maybeSingle();
    if (member) return member;

    const { data: ownedLab } = await db
      .from("labs")
      .select("id")
      .eq("id", requestedLabId)
      .eq("owner_user_id", userId)
      .maybeSingle();
    if (ownedLab)
      return { lab_id: ownedLab.id, role: "owner", display_name: "Lab Owner" };
    return null;
  }

  const { data: firstMember } = await db
    .from("lab_members")
    .select("lab_id,role,display_name,is_active")
    .eq("user_id", userId)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();
  if (firstMember) return firstMember;

  const { data: firstOwned } = await db
    .from("labs")
    .select("id")
    .eq("owner_user_id", userId)
    .limit(1)
    .maybeSingle();
  if (firstOwned)
    return { lab_id: firstOwned.id, role: "owner", display_name: "Lab Owner" };
  return null;
}
