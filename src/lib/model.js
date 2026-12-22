export const categories = [
  "All",
  "Popular",
  "Diabetes",
  "Fever",
  "Heart",
  "Organ",
  "Vitamins",
  "Women",
  "Senior",
];
export const stages = {
  confirmed: "Booking Confirmed",
  collector_assigned: "Collector Assigned",
  sample_collected: "Sample Collected",
  lab_testing: "Lab Testing",
  report_ready: "Report Ready",
};
export const slots = ["6:30–8 AM", "8–10 AM", "10 AM–12 PM", "4–6 PM"];
export const mobile = /^[6-9]\d{9}$/;
export const money = (n) => "₹" + Number(n).toLocaleString("en-IN");
export const today = (offset = 0) =>
  new Date(Date.now() + 19800000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
export const displayDate = (d) =>
  d
    ? new Date(d + "T12:00:00+05:30").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      })
    : "Awaiting schedule";
export function available(date, slot) {
  const now = new Date(Date.now() + 19800000);
  return (
    slots.includes(slot) &&
    (date > today() ||
      (date === today() &&
        [390, 480, 600, 960][slots.indexOf(slot)] >
          now.getUTCHours() * 60 + now.getUTCMinutes()))
  );
}
export const defaults = { id: 1, upi: "truvitals@upi", phone: "9876543210" };
const basic = [
  "CBC",
  "Fasting Blood Sugar",
  "Lipid Profile",
  "Liver Function Test",
  "Kidney Function Test",
  "Urine R/M",
];
const full = [
  ...basic,
  "Thyroid Profile",
  "HbA1c",
  "Vitamin B12",
  "Iron Studies",
];
const no = "No fasting",
  fast = "8-10 hrs fasting",
  morning = "Morning preferred";
export const catalog = [
  [
    "cbc",
    "CBC (Complete Blood Count)",
    250,
    "Popular",
    4,
    no,
    "khoon blood count hemogram खून सीबीसी haemogram",
  ],
  [
    "fbs",
    "Blood Sugar Fasting (FBS)",
    80,
    "Diabetes",
    3,
    fast,
    "sugar glucose shakkar शुगर शक्कर khali pet",
  ],
  [
    "ppbs",
    "Blood Sugar PP (PPBS)",
    80,
    "Diabetes",
    3,
    "2 hrs after meal",
    "sugar glucose khane ke baad शुगर",
  ],
  [
    "hba1c",
    "HbA1c (3-Month Sugar)",
    450,
    "Diabetes",
    6,
    no,
    "sugar glycated शुगर",
  ],
  [
    "thyroid",
    "Thyroid Profile (T3, T4, TSH)",
    450,
    "Organ",
    6,
    morning,
    "thyroid थायराइड",
  ],
  [
    "lipid",
    "Lipid Profile (Cholesterol)",
    500,
    "Heart",
    6,
    "10-12 hrs fasting",
    "dil दिल कोलेस्ट्रॉल",
  ],
  [
    "lft",
    "LFT (Liver Function Test)",
    550,
    "Organ",
    6,
    fast,
    "jigar pet liver लिवर पेट",
  ],
  [
    "kft",
    "KFT (Kidney Function Test)",
    550,
    "Organ",
    6,
    no,
    "gurda kidney rft गुर्दा किडनी",
  ],
  ["vitd", "Vitamin D (25-OH)", 850, "Vitamins", 24, no, "vit d विटामिन"],
  ["b12", "Vitamin B12", 650, "Vitamins", 24, no, "vit b12 विटामिन"],
  [
    "iron",
    "Iron Studies + Ferritin",
    700,
    "Women",
    24,
    "Morning fasting",
    "loha आयरन",
  ],
  [
    "urine",
    "Urine Routine & Microscopy",
    120,
    "Organ",
    3,
    "Morning sample",
    "peshab urine rm पेशाब",
  ],
  [
    "dengue",
    "Dengue NS1 Antigen",
    600,
    "Fever",
    4,
    no,
    "bukhar bukhaar बुखार डेंगू",
  ],
  [
    "typhoid",
    "Typhoid (Widal / TyphiDot)",
    250,
    "Fever",
    4,
    no,
    "bukhar bukhaar बुखार टाइफाइड",
  ],
  ["crp", "CRP / ESR (Infection)", 300, "Fever", 4, no, "bukhar bukhaar बुखार"],
  [
    "basic",
    "Basic Swasthya Checkup",
    999,
    "Popular",
    6,
    "10-12 hrs fasting, morning urine sample",
    "swasthya health",
    1650,
    basic,
    45,
  ],
  [
    "complete",
    "Complete Full Body Checkup",
    1799,
    "Popular",
    24,
    "10-12 hrs fasting, morning urine sample",
    "full body health",
    3200,
    full,
    70,
  ],
  [
    "diabetes",
    "Diabetes Care Panel",
    899,
    "Diabetes",
    6,
    "8-10 hrs fasting, PP sample 2 hrs after meal",
    "sugar शुगर",
    1450,
    ["FBS", "PPBS", "HbA1c", "KFT", "Urine Microalbumin"],
  ],
  [
    "fever",
    "Fever & Monsoon Panel",
    1099,
    "Fever",
    6,
    "No fasting, morning urine sample",
    "bukhar bukhaar बुखार",
    1700,
    ["CBC", "Dengue NS1", "Malaria Antigen", "Typhoid", "Urine R/M"],
  ],
  [
    "women",
    "Women's Wellness Pack",
    1899,
    "Women",
    24,
    "Morning fasting",
    "mahila महिला",
    3100,
    ["CBC", "Thyroid", "Iron/Ferritin", "Calcium", "Vitamin D", "Vitamin B12"],
  ],
  [
    "senior",
    "Senior Citizen Master Pack",
    2299,
    "Senior",
    24,
    "10-12 hrs fasting, morning urine sample",
    "full body elderly",
    3999,
    [...full, "Vitamin D", "Calcium", "Electrolytes"],
    75,
  ],
].map(
  (
    [
      id,
      name,
      price,
      category,
      hours,
      prep,
      keywords,
      mrp = null,
      included = [],
      parameters = null,
    ],
    position,
  ) => ({
    id,
    name,
    price,
    category,
    tat: hours === 24 ? "24 hrs" : "Same day (" + hours + " hrs)",
    prep,
    keywords,
    mrp,
    included,
    parameters,
    position,
    sample:
      id === "urine"
        ? "Urine"
        : included.some((x) => x.includes("Urine"))
          ? "Blood & urine"
          : "Blood",
    active: true,
    popular: [0, 1, 3, 4, 5, 15, 16].includes(position),
  }),
);
export const doctors = [
  "Dr. Aditi Sharma",
  "Dr. Rajesh Mehta",
  "Aarogya Family Clinic",
].map((name, i) => ({ id: "doc" + i, name }));
export const inventory = [
  "EDTA Vials",
  "Fluoride Vials",
  "5ml Syringes",
  "Dengue NS1 Kits",
  "Typhoid Kits",
  "Glucose Strips",
  "Alcohol Swabs",
  "Urine Containers",
].map((name, i) => ({
  id: "kit" + i,
  name,
  current_stock: [82, 30, 120, 5, 12, 15, 200, 34][i],
  min_threshold: [20, 15, 30, 5, 5, 20, 50, 12][i],
}));
export const summary = (items, members, mode, rules = {}) => {
  const subtotal = items.reduce(
    (sum, t) => sum + t.price * (t.qty ?? members),
    0,
  );
  const percent = members >= 3 ? 15 : members === 2 ? 10 : 0;
  const discount = Math.round((subtotal * percent) / 100);
  const freeAbove = rules?.home_fee_free_above ?? 500;
  const feeAmount = rules?.home_fee_amount ?? 100;
  const fee =
    mode === "Home" && subtotal > 0 && subtotal < freeAbove ? feeAmount : 0;
  return { subtotal, percent, discount, fee, total: subtotal - discount + fee };
};
export const snapshot = (items) =>
  items.map(({ id, name, price, prep }) => ({ id, name, price, prep }));
export const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) =>
    n.toString(16).padStart(2, "0"),
  )
    .join("")
    .toUpperCase();
export function familyItems(tests, groups) {
  return tests
    .filter((t) => t.active)
    .map((t) => ({
      ...t,
      qty: groups.filter((p) => p.ids.includes(t.id)).length,
    }))
    .filter((t) => t.qty);
}
export function makeBooking(input, tests, rules = {}) {
  const {
    name,
    phone,
    mode,
    members,
    age,
    gender,
    date,
    slot,
    payment,
    ids,
    location,
    address,
    prescription,
  } = input;
  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.length > 100 ||
    typeof phone !== "string" ||
    !mobile.test(phone) ||
    !["Home", "Lab"].includes(mode)
  )
    throw Error("Check the name, mobile number and collection mode.");
  const id = (rules?.prefix || "TV") + "-" + today().slice(0, 4) + "-" + uid();
  const base = {
    id,
    booking_code: id,
    ...(rules?.lab_id ? { lab_id: rules.lab_id } : {}),
    name: name.trim(),
    phone,
    mode,
    members: 1,
    status: "confirmed",
    paid: false,
    payment: "Cash",
    items: [],
    total: 0,
    created_at: new Date().toISOString(),
  };
  if (prescription) {
    if (
      typeof prescription !== "string" ||
      prescription.length > 546160 ||
      !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(prescription)
    )
      throw Error("Invalid prescription photo.");
    return { ...base, prescription_path: prescription, prescription };
  }
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    !Number.isInteger(members) ||
    members < 1 ||
    members > 5 ||
    !Number.isInteger(age) ||
    age < 0 ||
    age > 120 ||
    !["Male", "Female", "Other"].includes(gender) ||
    !["Cash", "UPI"].includes(payment)
  )
    throw Error("Check patient and test details.");
  if (
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    !available(date, slot) ||
    isNaN(Date.parse(date))
  )
    throw Error("Select an upcoming time slot.");
  if (
    mode === "Home" &&
    (typeof address !== "string" ||
      address.trim().length < 5 ||
      address.length > 500)
  )
    throw Error("Enter the full home address.");
  if (
    mode === "Home" &&
    (typeof input.pin !== "string" || !/^\d{6}$/.test(input.pin))
  )
    throw Error("Enter a six-digit PIN code.");
  const family = [];
  let items = snapshot(tests.filter((t) => t.active && ids.includes(t.id)));
  if (items.length !== ids.length) throw Error("Review unavailable tests.");
  if (members > 1) {
    const groups = input.people;
    if (!Array.isArray(groups) || groups.length !== members)
      throw Error("Add each family member.");
    for (const p of groups) {
      if (
        typeof p.name !== "string" ||
        p.name.trim().length < 2 ||
        p.name.length > 100 ||
        !Number.isInteger(p.age) ||
        p.age < 0 ||
        p.age > 120 ||
        !["Male", "Female", "Other"].includes(p.gender) ||
        !Array.isArray(p.ids) ||
        !p.ids.length
      )
        throw Error("Check each member’s details and tests.");
      const selected = snapshot(
        tests.filter((t) => t.active && p.ids.includes(t.id)),
      );
      if (selected.length !== p.ids.length) throw Error("Review family tests.");
      family.push({
        name: p.name.trim(),
        age: p.age,
        gender: p.gender,
        items: selected,
      });
    }
    if (
      family[0].name !== base.name ||
      family[0].age !== age ||
      family[0].gender !== gender
    )
      throw Error("Review lead patient details.");
    items = familyItems(tests, groups).map(
      ({ id, name, price, prep, qty }) => ({ id, name, price, prep, qty }),
    );
  }
  const { total } = summary(items, members, mode, rules);
  if (total !== input.total)
    throw Error("Prices changed. Review your booking.");
  return {
    ...base,
    items,
    family,
    pin: mode === "Home" ? input.pin : null,
    members,
    total,
    age,
    gender,
    date,
    slot,
    payment,
    address: mode === "Home" ? address.trim() : "",
    location:
      mode === "Home" &&
      /^https:\/\/www\.google\.com\/maps\?q=-?[\d.]+,-?[\d.]+$/.test(location)
        ? location
        : "",
  };
}
export const demoLabs = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    slug: "truvitals-demo",
    lab_name: "TruVitals Diagnostics",
    tagline: "Accurate Reports. Zero Wait.",
    phone: "9876543210",
    whatsapp_number: "9876543210",
    address: "14 MG Road, Vijay Nagar",
    city: "Indore",
    upi_id: "truvitals@upi",
    logo_url: "/mark.svg",
    home_fee_free_above: 500,
    home_fee_amount: 100,
    zones: {
      452001: [4, 4, 4, 3],
      452010: [2, 3, 0, 2],
      452016: [0, 2, 3, 1],
    },
    is_active: true,
    created_at: new Date().toISOString(),
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    slug: "citycare-demo",
    lab_name: "CityCare Pathology Lab",
    tagline: "Trusted Neighborhood Diagnostics.",
    phone: "9822001122",
    whatsapp_number: "9822001122",
    address: "208 FC Road, Shivajinagar",
    city: "Pune",
    upi_id: "citycare.pune@upi",
    logo_url: "/mark.svg",
    home_fee_free_above: 700,
    home_fee_amount: 80,
    zones: {
      411004: [3, 3, 2, 2],
      411001: [2, 2, 2, 1],
      411038: [1, 2, 2, 2],
    },
    is_active: true,
    created_at: new Date().toISOString(),
  },
];
export const demos = [0, 1].map((i) => {
  const items = snapshot(i ? [catalog[0], catalog[6]] : [catalog[16]]);
  const id = "TV-DEMO-10" + (i + 1);
  return {
    id,
    lab_id: demoLabs[0].id,
    booking_code: id,
    name: i ? "Rohan Kapoor" : "Priya Singh",
    phone: i ? "9876504321" : "9876543210",
    gender: i ? "Male" : "Female",
    age: i ? 42 : 34,
    date: today(),
    slot: slots[i],
    mode: i ? "Home" : "Lab",
    pin: i ? "452001" : null,
    members: 1,
    family: [],
    items,
    total: summary(items, 1, "Lab").total,
    status: i ? "sample_collected" : "report_ready",
    payment: "UPI",
    paid: true,
    address: i ? "24 Park Road, Indore" : "",
    doctor_id: doctors[i].id,
    created_at: new Date().toISOString(),
    paid_at: new Date().toISOString(),
    report_pdf_path: i ? null : "demo",
    report: i ? null : "demo",
    reports: {},
    received: [],
  };
});
// A real, self-contained, non-clinical PDF for the download demo.
export function samplePDF(
  labName = "TruVitals Diagnostics",
  bookingCode = "TV-DEMO-101",
) {
  const clean = (s) =>
    String(s).replace(/[^\x20-\x7E]/g, "").replace(/[()\\]/g, " ");
  const stream =
    "BT /F1 21 Tf 50 760 Td (" +
    clean(labName) +
    ") Tj 0 -46 Td /F1 14 Tf (" +
    clean(bookingCode) +
    "  |  Sample PDF) Tj 0 -30 Td (Delivery demonstration only. No patient data or results.) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 595 842] /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
  ];
  let pdf = "%PDF-1.4\n",
    xref = "xref\n0 6\n0000000000 65535 f \n";
  objects.forEach((o, i) => {
    xref += String(pdf.length).padStart(10, "0") + " 00000 n \n";
    pdf += i + 1 + " 0 obj\n" + o + "\nendobj\n";
  });
  return (
    pdf +
    xref +
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
    pdf.length +
    "\n%%EOF"
  );
}
