import { slots, available, today } from "./model.js";
export const demoZones = {
  452001: [4, 4, 4, 3],
  452010: [2, 3, 0, 2],
  452016: [0, 2, 3, 1],
};
export const canMove = (b) =>
  Boolean(b.date && ["confirmed", "collector_assigned"].includes(b.status));
export const validDate = (d) =>
  typeof d === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
export function vacancies(zones, bookings, pin, date) {
  if (!validDate(date)) throw Error("Choose a valid date.");
  if (!/^[1-9]\d{5}$/.test(pin) || !zones?.[pin])
    throw Error("Home collection unavailable for this PIN. Try a lab visit.");
  return slots.map((slot, i) =>
    Math.max(
      0,
      zones[pin][i] -
        bookings.filter(
          (b) =>
            b.pin === pin &&
            b.date === date &&
            b.slot === slot &&
            b.mode === "Home",
        ).length,
    ),
  );
}
export function checkSlot(data, b) {
  if (!validDate(b.date) || !available(b.date, b.slot))
    throw Error("Choose an upcoming slot.");
  const zones = data.zones ?? data.settings?.[0]?.zones ?? {};
  if (b.mode === "Home" && Object.keys(zones).length > 0) {
    if (!vacancies(zones, data.bookings, b.pin, b.date)[slots.indexOf(b.slot)])
      throw Error("Slot full. Select another time.");
  }
}
export const roles = ["owner", "reception", "collector", "staff", "lab"];
export const profileList = (b) =>
  b.family?.length
    ? b.family
    : [{ name: b.name, age: b.age, gender: b.gender, items: b.items }];
export const labelCode = (b, i) => b.id + "-" + (i + 1);
export function allowedChange(role, key, changes) {
  if (role === "owner" || role === "staff") return true;
  if (role === "reception") {
    if (["tests", "doctors", "inventory", "bookings"].includes(key)) {
      if (key !== "bookings") return true;
      const fields = [
        "collector",
        "doctor_id",
        "payment",
        "paid",
        "paid_at",
        "status",
        "items",
        "total",
        "address",
        "date",
        "slot",
        "pin",
        "received",
        "report",
        "report_pdf_path",
        "reports",
      ];
      return Object.keys(changes).every(
        (k) => k === "id" || k === "lab_id" || fields.includes(k),
      );
    }
    return false;
  }
  if (key !== "bookings") return false;
  const fields =
    {
      collector: ["status", "payment", "paid", "paid_at"],
      lab: ["report", "report_pdf_path", "reports", "status", "received"],
    }[role] || [];
  return Object.keys(changes).every(
    (k) => k === "id" || k === "lab_id" || fields.includes(k),
  );
}
export const usableStock = (i) =>
  i.current_stock +
  (i.batches || []).reduce(
    (sum, b) => sum + (b.expiry >= today() ? b.qty : 0),
    0,
  );
