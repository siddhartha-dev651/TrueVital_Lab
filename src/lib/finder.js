import { today, slots, money } from "./model.js";
export const normalize = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\d]+/gu, " ")
    .trim();
const has = (s, phrase) =>
  phrase && (" " + s + " ").includes(" " + phrase + " ");
export function findTests(query, tests, smart = false) {
  const q = normalize(query);
  const words = q
    .split(" ")
    .filter(
      (w) =>
        ![
          "test",
          "tests",
          "ka",
          "aur",
          "and",
          "please",
          "hai",
          "chahiye",
          "for",
          "mujhe",
          "batao",
          "ki",
          "price",
          "rate",
          "cost",
          "prep",
          "fasting",
          "charges",
          "kya",
        ].includes(w),
    );
  return tests.filter((t) => {
    const key = normalize(
      [t.name, t.keywords, t.id, t.category, ...t.included].join(" "),
    );
    return (
      !q ||
      key.includes(q) ||
      (smart && words.some((w) => w.length > 1 && has(key, w)))
    );
  });
}
export const blocked = (q) =>
  /symptom|diagnos|treat|suggest|recommend|normal|interpret|analyse|analyz|clinical|medicine|disease|bukha|dard|bimar|cancer|illness|pain|high|\blow\b|level|result|values?|range|fever(?!\s*(?:&\s*monsoon\s*)?panel)|chakkar|दर्द|बीमार|बुखार|रिपोर्ट का मतलब|\d+\s*(mg|mmol|%|g\/)|which test|kaun sa|konsa/i.test(
    q,
  );
export const refuse =
  "Please consult a doctor for medical questions. Iske liye doctor se salah lein. I can help with prices, preparation, collection and tracking.";
export function reception(q, tests, decision, lab) {
  if (
    blocked(q) ||
    decision?.intent === "refuse" ||
    /explain|meaning|matlab|what does|samjha|समझ|मतलब|report.{0,15}mean/i.test(
      q,
    )
  )
    return refuse;
  const hi =
    /[\u0900-\u097f]|\b(kya|kitna|kaise|hai|ghar|ka|ki|batao|kab|khoon|khali|karna|hoga|chahiye|mein)\b/i.test(
      q,
    );
  const intent = decision?.intent;
  const matches = decision?.ids?.length
    ? tests.filter((t) => decision.ids.includes(t.id))
    : findTests(q, tests, true);
  const freeAbove = money(lab?.home_fee_free_above ?? 500);
  const feeAmount = money(lab?.home_fee_amount ?? 100);
  if (intent === "track" || /track|download|status|report|ट्रैक|रिपोर्ट/i.test(q))
    return hi
      ? "Track Sample mein booking code aur mobile ke last 4 digits (ya booking ID) daalein. PDF ke liye OTP verify karein."
      : "Open Track Sample and enter your booking code with the last 4 digits of your mobile. Download your PDF directly after OTP verification.";
  if (
    intent === "collection" ||
    /home|collection|timing|ghar|slot|घर|समय/i.test(q)
  )
    return hi
      ? `Ghar se collection ${freeAbove} se free hai, usse kam par ${feeAmount}. Slots (IST) ` +
          slots.join(", ")
      : `Home collection is free from ${freeAbove}, otherwise ${feeAmount}. Slots (IST) ` +
          slots.join(", ") +
          ". Choose Lab Visit to skip the fee.";
  if (matches.length && q.trim())
    return (
      (hi ? "Fees aur taiyaari" : "Rates and preparation") +
      "\n" +
      matches
        .slice(0, 6)
        .map((t) => t.name + " · " + money(t.price) + " · " + t.prep)
        .join("\n")
    );
  if (
    intent === "rules" ||
    /book|payment|family|discount|rules|upi|cash/i.test(q)
  )
    return hi
      ? "Tray mein tests add karein. 2 members par 10%, 3–5 par 15% discount hai. UPI ya cash."
      : "Add tests to your tray and choose a slot. Families save 10% for two or 15% for three to five members. Pay by UPI or cash.";
  if (/price|test|prep|fast|cost|fees|rate|कीमत/i.test(q))
    return hi
      ? "Test ka naam batayein, jaise CBC ya sugar."
      : "Which test? Enter a name such as CBC or sugar for its price and preparation.";
  return refuse;
}
export function parseNotes(text, tests) {
  const q = normalize(text);
  const phone = q.match(/\b[6-9]\d{9}\b/)?.[0] || "";
  const detail = q.match(
    /\b(\d{1,3})\s*(?:years?|yrs?|saal)?\s*(male|female|m|f)\b/,
  );
  const hour = Number(q.match(/\b(\d{1,2})(?: 30)?\s*(?:am|pm|baje|बजे)/)?.[1]);
  const slot =
    /shaam|sham|evening|pm|शाम/.test(q) || hour === 4 || hour === 16
      ? slots[3]
      : hour >= 10
        ? slots[2]
        : hour >= 8
          ? slots[1]
          : hour || /subah|morning|सुबह/.test(q)
            ? slots[0]
            : "";
  const name = text
    .split(/[0-9,]/)[0]
    .replace(/^(book|patient|name|for)\s+/i, "")
    .trim();
  const ids = tests
    .filter(
      (t) =>
        [
          t.id,
          normalize(t.name),
          ...(t.name.match(/\b[A-Z]{3,6}\b/g) || []),
        ].some((w) => has(q, normalize(w))) ||
        has(q, normalize(t.name.split(" (")[0])),
    )
    .map((t) => t.id);
  return {
    name,
    phone,
    age: detail?.[1] || "",
    gender: detail ? (detail[2].startsWith("m") ? "Male" : "Female") : "",
    date: today(/kal|tomorrow|कल/.test(q) ? 1 : 0),
    mode: /lab visit|at lab|lab pe/.test(q) ? "Lab" : "Home",
    slot,
    ids,
  };
}
