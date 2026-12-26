import {
  allowedChange,
  vacancies,
  checkSlot,
  canMove,
} from "./operations.js";
import {
  catalog,
  demoLabs,
  doctors as defaultDoctors,
  inventory as defaultInventory,
  makeBooking,
  samplePDF,
  snapshot,
  slots,
  summary,
  today,
  uid,
} from "./model.js";

import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  TELEGRAM_BOT_USERNAME,
  isLocalMode,
  apiUrl,
} from "./env.js";

export const local = isLocalMode;
export const DEFAULT_LAB_SLUG = "truvitals-demo";

const storageKey = "truvitals.saas.v1";
const sessionKey = "truvitals.saas.session";
const activeLabKey = "truvitals.saas.activeLab";
const names = {
  labs: "labs",
  tests: "tests_catalog",
  bookings: "bookings",
  doctors: "doctors_ledger",
  inventory: "inventory_kits",
  members: "lab_members",
  invites: "lab_invites",
  audit: "audit_events",
};

const TRUVITALS_ID = demoLabs[0].id;
const CITYCARE_ID = demoLabs[1].id;

const DEMO_USERS = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    email: "admin@truvitals.in",
    password: "admin123",
    display_name: "TruVitals Owner",
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    email: "reception@truvitals.in",
    password: "admin123",
    display_name: "TruVitals Reception",
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    email: "collector@truvitals.in",
    password: "admin123",
    display_name: "Amit Collector",
  },
  {
    id: "20000000-0000-4000-8000-000000000001",
    email: "admin@citycare.in",
    password: "admin123",
    display_name: "CityCare Owner",
  },
  {
    id: "20000000-0000-4000-8000-000000000002",
    email: "reception@citycare.in",
    password: "admin123",
    display_name: "CityCare Reception",
  },
  {
    id: "20000000-0000-4000-8000-000000000003",
    email: "collector@citycare.in",
    password: "admin123",
    display_name: "Suresh Collector",
  },
];

const PUBLIC_LAB_COLUMNS =
  "id,slug,lab_name,tagline,phone,whatsapp_number,address,city,upi_id,logo_url,home_fee_free_above,home_fee_amount,zones,catalog_changed_at,is_active,created_at";

const safePublicLab = (lab) =>
  lab
    ? {
        id: lab.id,
        slug: lab.slug,
        lab_name: lab.lab_name,
        tagline: lab.tagline,
        phone: lab.phone,
        whatsapp_number: lab.whatsapp_number,
        address: lab.address,
        city: lab.city,
        upi_id: lab.upi_id,
        logo_url: lab.logo_url,
        home_fee_free_above: lab.home_fee_free_above ?? 500,
        home_fee_amount: lab.home_fee_amount ?? 100,
        zones: lab.zones || {},
        catalog_changed_at: lab.catalog_changed_at || null,
        is_active: lab.is_active !== false,
        created_at: lab.created_at,
      }
    : null;

const normalizeSlug = (slug) =>
  String(slug || "")
    .trim()
    .toLowerCase();

const newUuid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = crypto.getRandomValues(new Uint8Array(1))[0] % 16;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

const newInviteCode = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(
    crypto.getRandomValues(new Uint8Array(8)),
    (n) => chars[n % chars.length],
  ).join("");
};

function seedDemoData() {
  const now = new Date().toISOString();
  const labs = demoLabs.map((l, i) => ({
    ...l,
    owner_user_id: i === 0 ? DEMO_USERS[0].id : DEMO_USERS[3].id,
    zones: structuredClone(l.zones),
  }));

  const members = [
    {
      id: "m-tv-1",
      lab_id: TRUVITALS_ID,
      user_id: DEMO_USERS[0].id,
      email: DEMO_USERS[0].email,
      role: "owner",
      display_name: DEMO_USERS[0].display_name,
      phone: "9876543210",
      is_active: true,
      created_at: now,
    },
    {
      id: "m-tv-2",
      lab_id: TRUVITALS_ID,
      user_id: DEMO_USERS[1].id,
      email: DEMO_USERS[1].email,
      role: "reception",
      display_name: DEMO_USERS[1].display_name,
      phone: "9876543211",
      is_active: true,
      created_at: now,
    },
    {
      id: "m-tv-3",
      lab_id: TRUVITALS_ID,
      user_id: DEMO_USERS[2].id,
      email: DEMO_USERS[2].email,
      role: "collector",
      display_name: DEMO_USERS[2].display_name,
      phone: "9876543212",
      is_active: true,
      created_at: now,
    },
    {
      id: "m-cc-1",
      lab_id: CITYCARE_ID,
      user_id: DEMO_USERS[3].id,
      email: DEMO_USERS[3].email,
      role: "owner",
      display_name: DEMO_USERS[3].display_name,
      phone: "9822001122",
      is_active: true,
      created_at: now,
    },
    {
      id: "m-cc-2",
      lab_id: CITYCARE_ID,
      user_id: DEMO_USERS[4].id,
      email: DEMO_USERS[4].email,
      role: "reception",
      display_name: DEMO_USERS[4].display_name,
      phone: "9822001123",
      is_active: true,
      created_at: now,
    },
    {
      id: "m-cc-3",
      lab_id: CITYCARE_ID,
      user_id: DEMO_USERS[5].id,
      email: DEMO_USERS[5].email,
      role: "collector",
      display_name: DEMO_USERS[5].display_name,
      phone: "9822001124",
      is_active: true,
      created_at: now,
    },
  ];

  const tests = [
    ...catalog.map((t) => ({ ...t, lab_id: TRUVITALS_ID })),
    ...catalog.map((t) => ({
      ...t,
      lab_id: CITYCARE_ID,
      price:
        t.id === "cbc"
          ? 280
          : t.id === "complete"
            ? 1899
            : t.id === "basic"
              ? 1049
              : t.price,
    })),
  ];

  const doctors = [
    ...defaultDoctors.map((d) => ({ ...d, lab_id: TRUVITALS_ID })),
    ...[
      "Dr. Vikram Deshmukh",
      "Dr. Sneha Kulkarni",
      "Sahyadri Care Clinic",
    ].map((name, i) => ({ id: "doc" + i, name, lab_id: CITYCARE_ID })),
  ];

  const inventory = [
    ...defaultInventory.map((k) => ({
      ...k,
      lab_id: TRUVITALS_ID,
      batches: [],
      revision: 0,
    })),
    ...defaultInventory.map((k, i) => ({
      ...k,
      lab_id: CITYCARE_ID,
      current_stock: [45, 22, 95, 3, 18, 12, 140, 28][i],
      batches: [],
      revision: 0,
    })),
  ];

  const tvItems1 = snapshot([catalog[16]]);
  const tvItems2 = snapshot([catalog[0], catalog[6]]);
  const tvItems3 = snapshot([catalog[4]]);
  const ccTests = tests.filter((t) => t.lab_id === CITYCARE_ID);
  const ccItems1 = snapshot([ccTests[15]]);
  const ccItems2 = snapshot([ccTests[0], ccTests[5]]);
  const ccItems3 = snapshot([ccTests[3]]);

  const bookings = [
    {
      id: "TV-DEMO-101",
      booking_code: "TV-DEMO-101",
      lab_id: TRUVITALS_ID,
      name: "Priya Singh",
      phone: "9876543210",
      gender: "Female",
      age: 34,
      date: today(),
      slot: slots[0],
      mode: "Lab",
      pin: null,
      members: 1,
      family: [],
      items: tvItems1,
      total: summary(tvItems1, 1, "Lab", labs[0]).total,
      status: "report_ready",
      payment: "UPI",
      paid: true,
      address: "",
      collector: null,
      doctor_id: "doc0",
      created_at: now,
      paid_at: now,
      report_pdf_path: "demo",
      report: "demo",
      reports: {},
      received: [],
    },
    {
      id: "TV-DEMO-102",
      booking_code: "TV-DEMO-102",
      lab_id: TRUVITALS_ID,
      name: "Rohan Kapoor",
      phone: "9876504321",
      gender: "Male",
      age: 42,
      date: today(),
      slot: slots[1],
      mode: "Home",
      pin: "452001",
      members: 1,
      family: [],
      items: tvItems2,
      total: summary(tvItems2, 1, "Home", labs[0]).total,
      status: "sample_collected",
      payment: "UPI",
      paid: true,
      address: "24 Park Road, Indore",
      collector: "collector@truvitals.in",
      doctor_id: "doc1",
      created_at: now,
      paid_at: now,
      report_pdf_path: null,
      report: null,
      reports: {},
      received: [],
    },
    {
      id: "TV-DEMO-103",
      booking_code: "TV-DEMO-103",
      lab_id: TRUVITALS_ID,
      name: "Neha Verma",
      phone: "9876511223",
      gender: "Female",
      age: 29,
      date: today(1),
      slot: slots[0],
      mode: "Home",
      pin: "452010",
      members: 1,
      family: [],
      items: tvItems3,
      total: summary(tvItems3, 1, "Home", labs[0]).total,
      status: "collector_assigned",
      payment: "Cash",
      paid: false,
      address: "88 Vijay Nagar, Indore",
      collector: "collector@truvitals.in",
      doctor_id: "doc2",
      created_at: now,
      paid_at: null,
      report_pdf_path: null,
      report: null,
      reports: {},
      received: [],
    },
    {
      id: "CC-DEMO-201",
      booking_code: "CC-DEMO-201",
      lab_id: CITYCARE_ID,
      name: "Ananya Joshi",
      phone: "9822001122",
      gender: "Female",
      age: 31,
      date: today(),
      slot: slots[0],
      mode: "Lab",
      pin: null,
      members: 1,
      family: [],
      items: ccItems1,
      total: summary(ccItems1, 1, "Lab", labs[1]).total,
      status: "report_ready",
      payment: "UPI",
      paid: true,
      address: "",
      collector: null,
      doctor_id: "doc0",
      created_at: now,
      paid_at: now,
      report_pdf_path: "demo",
      report: "demo",
      reports: {},
      received: [],
    },
    {
      id: "CC-DEMO-202",
      booking_code: "CC-DEMO-202",
      lab_id: CITYCARE_ID,
      name: "Siddharth Nair",
      phone: "9822112233",
      gender: "Male",
      age: 38,
      date: today(1),
      slot: slots[1],
      mode: "Home",
      pin: "411004",
      members: 1,
      family: [],
      items: ccItems2,
      total: summary(ccItems2, 1, "Home", labs[1]).total,
      status: "collector_assigned",
      payment: "Cash",
      paid: false,
      address: "17 Law College Road, Pune",
      collector: "collector@citycare.in",
      doctor_id: "doc1",
      created_at: now,
      paid_at: null,
      report_pdf_path: null,
      report: null,
      reports: {},
      received: [],
    },
    {
      id: "CC-DEMO-203",
      booking_code: "CC-DEMO-203",
      lab_id: CITYCARE_ID,
      name: "Kavita Rao",
      phone: "9822445566",
      gender: "Female",
      age: 46,
      date: today(1),
      slot: slots[2],
      mode: "Home",
      pin: "411001",
      members: 1,
      family: [],
      items: ccItems3,
      total: summary(ccItems3, 1, "Home", labs[1]).total,
      status: "confirmed",
      payment: "UPI",
      paid: false,
      address: "55 Koregaon Park, Pune",
      collector: null,
      doctor_id: "doc2",
      created_at: now,
      paid_at: null,
      report_pdf_path: null,
      report: null,
      reports: {},
      received: [],
    },
  ];

  return {
    labs,
    users: DEMO_USERS,
    members,
    invites: [],
    tests,
    doctors,
    inventory,
    bookings,
    audit: [],
  };
}

let client;
async function db() {
  if (!client)
    client = import("@supabase/supabase-js").then(({ createClient }) =>
      createClient(SUPABASE_URL, SUPABASE_ANON_KEY),
    );
  return client;
}
const unwrap = ({ data, error }) => {
  if (error) throw error;
  return data;
};

function read() {
  const raw = localStorage.getItem(storageKey);
  if (raw) {
    try {
      const data = JSON.parse(raw);
      if (Array.isArray(data.labs) && data.labs.length) {
        data.users ??= DEMO_USERS;
        data.members ??= [];
        data.invites ??= [];
        data.audit ??= [];
        return data;
      }
    } catch {
      /* reseed on corrupt local storage */
    }
  }
  const data = seedDemoData();
  write(data);
  return data;
}
function write(data) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch {
    throw Error(
      "Browser storage is full or blocked. Try a smaller file or connect Supabase.",
    );
  }
}

function getLocalSession() {
  try {
    const raw = sessionStorage.getItem(sessionKey);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function setLocalSession(session) {
  if (!session) sessionStorage.removeItem(sessionKey);
  else sessionStorage.setItem(sessionKey, JSON.stringify(session));
}

export function getSelectedLabId() {
  return sessionStorage.getItem(activeLabKey) || "";
}
export function setSelectedLabId(labId) {
  if (!labId) sessionStorage.removeItem(activeLabKey);
  else sessionStorage.setItem(activeLabKey, labId);
}

function resolveLab(data, labId) {
  const target = labId || getSelectedLabId();
  if (target) return data.labs.find((l) => l.id === target) || null;
  return data.labs[0] || null;
}

function labToSettings(lab) {
  return {
    id: 1,
    lab_id: lab.id,
    upi: lab.upi_id || "",
    upi_id: lab.upi_id || "",
    phone: lab.whatsapp_number || lab.phone || "",
    whatsapp_number: lab.whatsapp_number || lab.phone || "",
    home_fee_free_above: lab.home_fee_free_above ?? 500,
    home_fee_amount: lab.home_fee_amount ?? 100,
    zones: lab.zones || {},
  };
}

function log(data, labId, actor, key, record) {
  data.audit.unshift({
    id: uid(),
    lab_id: labId,
    actor: actor || "system",
    entity: key,
    target: record.id,
    detail: Object.keys(record)
      .filter((k) => k !== "id" && k !== "lab_id")
      .map((k) =>
        ["status", "paid", "slot", "date", "current_stock"].includes(k)
          ? k + " " + record[k]
          : k,
      )
      .join(", "),
    created_at: new Date().toISOString(),
  });
}

async function request(path, body, staff = false) {
  const headers = { "Content-Type": "application/json" };
  if (staff && !local)
    headers.Authorization =
      "Bearer " +
      (await (await db()).auth.getSession()).data.session?.access_token;
  const res = await fetch(apiUrl(path), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(path === "ai" ? 18000 : 25000),
  });
  if (!res.headers.get("content-type")?.includes("json"))
    throw Error("Server unavailable. Check API configuration.");
  const result = await res.json();
  if (!res.ok) {
    const err = Error(result.error || "Please try again.");
    err.payload = result;
    err.status = res.status;
    throw err;
  }
  return result;
}

export async function requestReportAccess({
  labSlug,
  bookingCode,
  phoneLast4,
  member = 0,
}) {
  const cleanSlug = normalizeSlug(labSlug);
  const cleanCode = String(bookingCode || "")
    .trim()
    .toUpperCase();
  const cleanLast4 = String(phoneLast4 || "").trim();
  if (!local) {
    try {
      const result = await request("report-access", {
        labSlug: cleanSlug,
        bookingCode: cleanCode,
        phoneLast4: cleanLast4,
        member,
      });
      if (result.report === "demo") {
        download(
          new Blob([samplePDF(result.labName, cleanCode)], {
            type: "application/pdf",
          }),
          result.fileName || cleanCode + ".pdf",
        );
        return { mode: "demo" };
      }
      if (!result.signedUrl) throw Error("Report link unavailable.");
      const blob = await fetch(result.signedUrl).then((r) => {
        if (!r.ok) throw Error("Download failed. Retry.");
        return r.blob();
      });
      download(blob, result.fileName || cleanCode + ".pdf");
      return { mode: "signed", expiresIn: result.expiresIn };
    } catch (err) {
      if (err?.payload?.fallback !== "local_demo") throw err;
    }
  }
  // Local demo fallback (or missing serverless env vars)
  const data = read();
  const lab = data.labs.find(
    (l) => l.slug.toLowerCase() === cleanSlug && l.is_active !== false,
  );
  const booking = lab
    ? data.bookings.find(
        (b) =>
          b.lab_id === lab.id &&
          (String(b.booking_code || b.id).toUpperCase() === cleanCode ||
            b.id.toUpperCase() === cleanCode) &&
          b.phone.slice(-4) === cleanLast4 &&
          b.status === "report_ready",
      )
    : null;
  if (!booking)
    throw Error(
      "Matching ready report not found. Check your booking code and last 4 digits.",
    );
  const pdfRef = booking.family?.length
    ? booking.reports?.[member]
    : booking.report_pdf_path || booking.report;
  if (!pdfRef) throw Error("Report PDF is not uploaded yet.");
  const fileName =
    (booking.booking_code || booking.id) +
    (member ? "-" + (member + 1) : "") +
    ".pdf";
  const blob =
    pdfRef === "demo"
      ? new Blob([samplePDF(lab.lab_name, booking.booking_code || booking.id)], {
          type: "application/pdf",
        })
      : await fetch(pdfRef).then((r) => r.blob());
  download(blob, fileName);
  return { mode: "local_demo" };
}

export async function uploadPrescriptionImage({
  labId,
  labSlug,
  bookingCode,
  imageDataUrl,
}) {
  if (local) return { mode: "local_preview", path: imageDataUrl };
  try {
    return await request("upload-prescription", {
      labId,
      labSlug,
      bookingCode,
      imageDataUrl,
    });
  } catch (err) {
    if (err?.payload?.fallback === "local_preview")
      return { mode: "local_preview", path: imageDataUrl };
    throw err;
  }
}

export const ai = async (action, text, extra = {}) => {
  const privateAction = ["quick_entry", "prescription_extract"].includes(
    action,
  );
  if (local && privateAction)
    throw Error("Verified Supabase staff sign-in required.");
  return request("ai", { action, text, ...extra }, privateAction);
};

// ============================================================================
// Auth & Multi-Tenant Lab / Membership APIs
// ============================================================================

export async function currentUser() {
  if (local) {
    const s = getLocalSession();
    return s
      ? { id: s.user_id, email: s.email, display_name: s.display_name }
      : null;
  }
  const session = (await (await db()).auth.getSession()).data.session;
  if (!session?.user) return null;
  return {
    id: session.user.id,
    email: session.user.email,
    display_name:
      session.user.user_metadata?.display_name || session.user.email,
  };
}

export async function login(email, password) {
  const normalized = String(email || "")
    .trim()
    .toLowerCase();
  if (local) {
    const data = read();
    const user = data.users.find(
      (u) => u.email.toLowerCase() === normalized && u.password === password,
    );
    if (!user) throw Error("Incorrect demo email or password.");
    const membership = data.members.find(
      (m) => m.user_id === user.id && m.is_active,
    );
    setLocalSession({
      user_id: user.id,
      email: user.email,
      display_name: user.display_name,
    });
    if (membership) setSelectedLabId(membership.lab_id);
    return user;
  }
  const { user } = unwrap(
    await (await db()).auth.signInWithPassword({ email: normalized, password }),
  );
  const myLabs = await listMyLabs();
  if (myLabs.length) setSelectedLabId(myLabs[0].lab_id);
  return user;
}

export const slugify = (text) =>
  String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 62);

export async function compressLogo(file) {
  if (!file?.type.startsWith("image/") || file.size > 10000000)
    throw Error("Choose a logo image up to 10 MB.");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const max = 240;
  const ratio = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob || blob.size > 180000) {
    const jpeg = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!jpeg) throw Error("Could not process logo image.");
    return asDataURL(jpeg);
  }
  return asDataURL(blob);
}

export async function register(email, password, displayName = "Lab Owner") {
  const normalized = String(email || "")
    .trim()
    .toLowerCase();
  if (!normalized || !password || password.length < 6)
    throw Error("Enter a valid email and password (6+ characters).");
  if (local) {
    const data = read();
    if (data.users.some((u) => u.email.toLowerCase() === normalized))
      throw Error("An account with this email already exists.");
    const user = {
      id: newUuid(),
      email: normalized,
      password,
      display_name: displayName.trim() || normalized,
    };
    data.users.push(user);
    write(data);
    setLocalSession({
      user_id: user.id,
      email: user.email,
      display_name: user.display_name,
    });
    return { user, needsConfirmation: false };
  }
  const result = unwrap(
    await (await db()).auth.signUp({
      email: normalized,
      password,
      options: { data: { display_name: displayName.trim() || normalized } },
    }),
  );
  return { user: result.user, needsConfirmation: !result.session };
}

export async function logout() {
  setSelectedLabId("");
  if (local) setLocalSession(null);
  else unwrap(await (await db()).auth.signOut());
}

export async function getLabBySlug(slug) {
  const clean = normalizeSlug(slug);
  if (!clean) return null;
  if (local) {
    const lab = read().labs.find(
      (l) => l.slug.toLowerCase() === clean && l.is_active !== false,
    );
    return safePublicLab(lab);
  }
  const supa = await db();
  const rows = unwrap(
    await supa.rpc("get_public_lab_by_slug", { p_slug: clean }),
  );
  const row = Array.isArray(rows) ? rows[0] : rows;
  return safePublicLab(row || null);
}

export async function listDemoLabs() {
  if (local) {
    return read()
      .labs.filter((l) =>
        ["truvitals-demo", "citycare-demo"].includes(l.slug),
      )
      .map(safePublicLab);
  }
  try {
    const supa = await db();
    const rows = unwrap(
      await supa
        .from("public_labs")
        .select(PUBLIC_LAB_COLUMNS)
        .in("slug", ["truvitals-demo", "citycare-demo"]),
    );
    if (rows?.length) return rows.map(safePublicLab);
  } catch {
    /* fallback to static preview metadata on landing page */
  }
  return demoLabs.map(safePublicLab);
}

export async function listMyLabs() {
  if (local) {
    const session = getLocalSession();
    if (!session) return [];
    const data = read();
    return data.members
      .filter((m) => m.user_id === session.user_id && m.is_active !== false)
      .map((m) => {
        const lab = data.labs.find((l) => l.id === m.lab_id);
        return lab ? { ...m, lab } : null;
      })
      .filter(Boolean);
  }
  const supa = await db();
  const user = (await supa.auth.getSession()).data.session?.user;
  if (!user) return [];
  const memberships = unwrap(
    await supa
      .from("lab_members")
      .select("id,lab_id,user_id,role,display_name,phone,is_active,created_at")
      .eq("user_id", user.id)
      .eq("is_active", true),
  );
  if (!memberships.length) return [];
  const labs = unwrap(
    await supa
      .from("labs")
      .select("*")
      .in(
        "id",
        memberships.map((m) => m.lab_id),
      ),
  );
  const byId = new Map(labs.map((l) => [l.id, l]));
  return memberships
    .map((m) => (byId.has(m.lab_id) ? { ...m, lab: byId.get(m.lab_id) } : null))
    .filter(Boolean);
}

export async function staffSession(labId) {
  const user = await currentUser();
  if (!user) return false;
  const memberships = await listMyLabs();
  if (!memberships.length) return false;
  const preferred = labId || getSelectedLabId();
  const active =
    memberships.find((m) => m.lab_id === preferred) || memberships[0];
  if (!active) return false;
  setSelectedLabId(active.lab_id);
  return active.role;
}

export async function createLab(payload) {
  const slug = normalizeSlug(payload.slug);
  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(slug))
    throw Error(
      "Use lowercase letters, numbers, and hyphens for the lab URL slug.",
    );
  if (!payload.lab_name || payload.lab_name.trim().length < 2)
    throw Error("Enter a lab name.");
  if (!/^[6-9]\d{9}$/.test(String(payload.phone || "").trim()))
    throw Error("Enter a valid 10-digit Indian mobile number.");
  const whatsapp = String(payload.whatsapp_number || payload.phone).trim();
  if (!/^[6-9]\d{9}$/.test(whatsapp))
    throw Error("Enter a valid 10-digit WhatsApp number.");

  if (local) {
    const session = getLocalSession();
    if (!session) throw Error("Sign in first to create a lab.");
    const data = read();
    if (data.labs.some((l) => l.slug.toLowerCase() === slug))
      throw Error("This lab URL slug is already taken.");
    const lab = {
      id: newUuid(),
      slug,
      lab_name: payload.lab_name.trim(),
      tagline: payload.tagline?.trim() || "Accurate Reports. Zero Wait.",
      owner_user_id: session.user_id,
      phone: String(payload.phone).trim(),
      whatsapp_number: whatsapp,
      address: payload.address?.trim() || "",
      city: payload.city?.trim() || "",
      upi_id: payload.upi_id?.trim() || "",
      logo_url: payload.logo_url?.trim() || null,
      home_fee_free_above: Number(payload.home_fee_free_above ?? 500),
      home_fee_amount: Number(payload.home_fee_amount ?? 100),
      zones: payload.zones || {},
      is_active: true,
      created_at: new Date().toISOString(),
    };
    data.labs.push(lab);
    data.members.push({
      id: newUuid(),
      lab_id: lab.id,
      user_id: session.user_id,
      email: session.email,
      role: "owner",
      display_name: payload.display_name?.trim() || session.display_name,
      phone: lab.phone,
      is_active: true,
      created_at: lab.created_at,
    });
    for (const t of catalog) data.tests.push({ ...t, lab_id: lab.id });
    for (const k of defaultInventory)
      data.inventory.push({
        ...k,
        lab_id: lab.id,
        batches: [],
        revision: 0,
      });
    log(data, lab.id, session.email, "labs", { id: lab.id, slug: lab.slug });
    write(data);
    setSelectedLabId(lab.id);
    return lab;
  }

  const supa = await db();
  const lab = unwrap(
    await supa.rpc("create_lab_with_defaults", {
      p_slug: slug,
      p_lab_name: payload.lab_name.trim(),
      p_phone: String(payload.phone).trim(),
      p_tagline: payload.tagline?.trim() || "Accurate Reports. Zero Wait.",
      p_whatsapp_number: whatsapp,
      p_address: payload.address?.trim() || "",
      p_city: payload.city?.trim() || "",
      p_upi_id: payload.upi_id?.trim() || "",
      p_logo_url: payload.logo_url?.trim() || null,
      p_home_fee_free_above: Number(payload.home_fee_free_above ?? 500),
      p_home_fee_amount: Number(payload.home_fee_amount ?? 100),
      p_display_name: payload.display_name?.trim() || "Lab Owner",
      p_zones: payload.zones || {},
    }),
  );
  if (lab?.id) setSelectedLabId(lab.id);
  return lab;
}

export async function updateLab(labId, patch) {
  if (!labId) throw Error("Lab ID required.");
  const allowed = [
    "lab_name",
    "tagline",
    "phone",
    "whatsapp_number",
    "address",
    "city",
    "upi_id",
    "logo_url",
    "home_fee_free_above",
    "home_fee_amount",
    "zones",
    "is_active",
  ];
  const clean = Object.fromEntries(
    Object.entries(patch).filter(([k]) => allowed.includes(k)),
  );
  if (local) {
    const role = await staffSession(labId);
    if (role !== "owner") throw Error("Owner access required.");
    const data = read();
    const lab = data.labs.find((l) => l.id === labId);
    if (!lab) throw Error("Lab not found.");
    Object.assign(lab, clean);
    log(data, labId, getLocalSession()?.email, "labs", { id: labId, ...clean });
    write(data);
    return lab;
  }
  const supa = await db();
  return unwrap(
    await supa.from("labs").update(clean).eq("id", labId).select("*").single(),
  );
}

export async function createStaffInvite(
  labId,
  { role, display_name, expires_days = 7 },
) {
  if (!["reception", "collector"].includes(role))
    throw Error("Role must be reception or collector.");
  if (!display_name?.trim()) throw Error("Enter the staff member's name.");
  const expires_at = new Date(
    Date.now() + expires_days * 86400000,
  ).toISOString();
  const invite_code = newInviteCode();
  if (local) {
    const myRole = await staffSession(labId);
    if (myRole !== "owner") throw Error("Owner access required.");
    const data = read();
    const invite = {
      id: newUuid(),
      lab_id: labId,
      invite_code,
      role,
      display_name: display_name.trim(),
      used_by: null,
      expires_at,
      created_at: new Date().toISOString(),
    };
    data.invites.unshift(invite);
    log(data, labId, getLocalSession()?.email, "lab_invites", {
      id: invite.id,
      role,
    });
    write(data);
    return invite;
  }
  const supa = await db();
  return unwrap(
    await supa
      .from("lab_invites")
      .insert({
        lab_id: labId,
        invite_code,
        role,
        display_name: display_name.trim(),
        expires_at,
      })
      .select("*")
      .single(),
  );
}

export async function listInvites(labId) {
  if (!labId) return [];
  if (local) {
    const role = await staffSession(labId);
    if (role !== "owner") return [];
    return read().invites.filter((i) => i.lab_id === labId);
  }
  const supa = await db();
  return unwrap(
    await supa
      .from("lab_invites")
      .select("*")
      .eq("lab_id", labId)
      .order("created_at", { ascending: false }),
  );
}

export async function joinLabByInvite(inviteCode) {
  const code = String(inviteCode || "")
    .trim()
    .toUpperCase();
  if (!code) throw Error("Enter an invite code.");
  if (local) {
    const session = getLocalSession();
    if (!session) throw Error("Sign in first to redeem an invite code.");
    const data = read();
    const invite = data.invites.find(
      (i) =>
        i.invite_code.toUpperCase() === code &&
        !i.used_by &&
        new Date(i.expires_at).getTime() > Date.now(),
    );
    if (!invite) throw Error("Invalid, used, or expired invite code.");
    const lab = data.labs.find((l) => l.id === invite.lab_id && l.is_active);
    if (!lab) throw Error("Target lab is inactive or missing.");
    if (
      data.members.some(
        (m) => m.lab_id === lab.id && m.user_id === session.user_id,
      )
    )
      throw Error("You are already a member of this lab.");
    const member = {
      id: newUuid(),
      lab_id: lab.id,
      user_id: session.user_id,
      email: session.email,
      role: invite.role,
      display_name: invite.display_name,
      phone: null,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    data.members.push(member);
    invite.used_by = session.user_id;
    log(data, lab.id, session.email, "lab_members", {
      id: member.id,
      role: invite.role,
    });
    write(data);
    setSelectedLabId(lab.id);
    return {
      lab_id: lab.id,
      slug: lab.slug,
      lab_name: lab.lab_name,
      role: invite.role,
      display_name: invite.display_name,
    };
  }
  const supa = await db();
  const joined = unwrap(
    await supa.rpc("join_lab_by_invite", { p_invite_code: code }),
  );
  if (joined?.lab_id) setSelectedLabId(joined.lab_id);
  return joined;
}

export async function listMembers(labId) {
  if (!labId) return [];
  if (local) {
    const role = await staffSession(labId);
    if (!role) return [];
    return read().members.filter((m) => m.lab_id === labId);
  }
  const supa = await db();
  return unwrap(
    await supa
      .from("lab_members")
      .select("id,lab_id,user_id,role,display_name,phone,is_active,created_at")
      .eq("lab_id", labId)
      .order("created_at", { ascending: true }),
  );
}

// ============================================================================
// Realtime Subscriptions & Data Loading
// ============================================================================

export async function watch(onChange, staff, labId) {
  if (local) {
    window.addEventListener("storage", onChange);
    return () => window.removeEventListener("storage", onChange);
  }
  const supa = await db();
  let channel = supa.channel("updates-" + (labId || "public"));
  const tables = staff
    ? ["tests", "bookings", "doctors", "inventory", "audit", "labs"]
    : ["tests", "labs"];
  for (const key of tables) {
    const filter =
      labId && key !== "labs"
        ? `lab_id=eq.${labId}`
        : labId && key === "labs"
          ? `id=eq.${labId}`
          : undefined;
    channel = channel.on(
      "postgres_changes",
      {
        schema: "public",
        table: names[key],
        event: "*",
        ...(filter ? { filter } : {}),
      },
      onChange,
    );
  }
  channel.subscribe();
  const timer = setInterval(() => {
    if (!document.hidden) onChange();
  }, 30000);
  return () => {
    clearInterval(timer);
    supa.removeChannel(channel);
  };
}

export async function loadLabPublicData(labSlug) {
  const lab = await getLabBySlug(labSlug);
  if (!lab) return null;
  let tests;
  if (local) {
    tests = read()
      .tests.filter((t) => t.lab_id === lab.id && t.active)
      .sort((a, b) => a.position - b.position);
  } else {
    const supa = await db();
    tests = unwrap(
      await supa
        .from("tests_catalog")
        .select("*")
        .eq("lab_id", lab.id)
        .eq("active", true)
        .order("position", { ascending: true }),
    );
  }
  return {
    lab,
    settings: labToSettings(lab),
    tests,
    active: tests,
  };
}

export async function loadData(staff, labId) {
  if (local) {
    const data = read();
    const lab = resolveLab(data, labId);
    if (!lab)
      return {
        lab: null,
        settings: labToSettings(demoLabs[0]),
        tests: [],
        bookings: [],
        doctors: [],
        inventory: [],
        audit: [],
        members: [],
        invites: [],
      };
    const session = getLocalSession();
    let bookings = staff
      ? data.bookings.filter((b) => b.lab_id === lab.id)
      : [];
    if (staff === "collector" && session)
      bookings = bookings.filter(
        (b) =>
          b.mode === "Home" &&
          b.collector?.toLowerCase() === session.email.toLowerCase() &&
          b.status === "collector_assigned",
      );
    const tests = data.tests
      .filter((t) => t.lab_id === lab.id && (staff ? true : t.active))
      .sort((a, b) => a.position - b.position);
    return {
      lab,
      settings: labToSettings(lab),
      tests,
      bookings,
      doctors:
        staff === "owner" || staff === "reception"
          ? data.doctors.filter((d) => d.lab_id === lab.id)
          : [],
      inventory:
        staff === "owner" || staff === "reception"
          ? data.inventory.filter((i) => i.lab_id === lab.id)
          : [],
      audit:
        staff === "owner" ? data.audit.filter((a) => a.lab_id === lab.id) : [],
      members: staff ? data.members.filter((m) => m.lab_id === lab.id) : [],
      invites:
        staff === "owner" ? data.invites.filter((i) => i.lab_id === lab.id) : [],
    };
  }

  const supa = await db();
  const targetLabId = labId || getSelectedLabId();
  if (!staff || !targetLabId) {
    const fallback = await loadLabPublicData(DEFAULT_LAB_SLUG);
    return {
      ...(fallback || {
        lab: null,
        settings: labToSettings(demoLabs[0]),
        tests: [],
      }),
      bookings: [],
      doctors: [],
      inventory: [],
      audit: [],
      members: [],
      invites: [],
    };
  }

  const lab = unwrap(
    await supa.from("labs").select("*").eq("id", targetLabId).single(),
  );
  const keys = ["tests", "bookings"];
  if (staff === "owner" || staff === "reception")
    keys.push("doctors", "inventory");
  if (staff === "owner") keys.push("audit", "invites");
  keys.push("members");

  const result = {};
  await Promise.all(
    keys.map(async (key) => {
      const rows = [];
      for (let i = 0; ; i += 500) {
        let query = supa.from(names[key]).select("*").eq("lab_id", targetLabId);
        if (key === "bookings" || key === "audit" || key === "invites")
          query = query.order("created_at", { ascending: false });
        const page = unwrap(await query.order("id").range(i, i + 499));
        rows.push(...page);
        if (page.length < 500) break;
      }
      result[key] = rows;
    }),
  );

  result.tests.sort((a, b) => a.position - b.position);
  return {
    lab,
    settings: labToSettings(lab),
    tests: result.tests,
    bookings: result.bookings || [],
    doctors: result.doctors || [],
    inventory: result.inventory || [],
    audit: result.audit || [],
    members: result.members || [],
    invites: result.invites || [],
  };
}

// ============================================================================
// Scoped CRUD Mutations
// ============================================================================

export async function save(key, record, insert = false, labId) {
  const targetLabId = labId || record.lab_id || getSelectedLabId();
  if (key === "settings") {
    const patch = {};
    if (record.upi !== undefined) patch.upi_id = record.upi;
    if (record.upi_id !== undefined) patch.upi_id = record.upi_id;
    if (record.phone !== undefined) patch.whatsapp_number = record.phone;
    if (record.whatsapp_number !== undefined)
      patch.whatsapp_number = record.whatsapp_number;
    if (record.home_fee_free_above !== undefined)
      patch.home_fee_free_above = Number(record.home_fee_free_above);
    if (record.home_fee_amount !== undefined)
      patch.home_fee_amount = Number(record.home_fee_amount);
    if (record.zones !== undefined) patch.zones = record.zones;
    if (record.lab_name !== undefined) patch.lab_name = record.lab_name;
    if (record.tagline !== undefined) patch.tagline = record.tagline;
    if (record.address !== undefined) patch.address = record.address;
    if (record.city !== undefined) patch.city = record.city;
    if (record.logo_url !== undefined) patch.logo_url = record.logo_url;
    return updateLab(targetLabId, patch);
  }
  if (!targetLabId) throw Error("Lab context missing.");

  if (local) {
    const role = await staffSession(targetLabId);
    const session = getLocalSession();
    if (!allowedChange(role, key, record)) throw Error("Permission denied.");
    const data = read();
    const lab = data.labs.find((l) => l.id === targetLabId);
    if (!lab) throw Error("Lab not found.");
    const rows = data[key];
    const index = rows.findIndex(
      (r) =>
        r.id === record.id && (key === "bookings" ? r.lab_id === targetLabId : r.lab_id === targetLabId),
    );
    if (record.revision && index >= 0 && record.revision !== (rows[index].revision || 0) + 1)
      throw Error("Stock changed. Refresh and retry.");
    if (key === "bookings" && index >= 0) {
      const current = rows[index];
      if (
        record.date &&
        (record.date !== current.date ||
          record.slot !== current.slot ||
          record.pin !== current.pin)
      )
        checkSlot(
          {
            zones: lab.zones,
            bookings: data.bookings.filter((b) => b.lab_id === targetLabId),
          },
          { ...current, ...record },
        );
      if (
        record.reports &&
        Object.keys(current.reports || {}).some((k) => !record.reports[k])
      )
        throw Error("Report list changed. Refresh before uploading.");
      if (
        role === "collector" &&
        (current.collector?.toLowerCase() !== session?.email?.toLowerCase() ||
          current.status !== "collector_assigned" ||
          record.status !== "sample_collected")
      )
        throw Error("Job no longer assigned.");
      if (
        record.received &&
        current.received?.length !== undefined &&
        record.received.length !== current.received.length + 1
      )
        throw Error("Scan already recorded or outdated.");
    }
    const payload = { ...record, lab_id: targetLabId };
    if (key === "bookings" && payload.report_pdf_path !== undefined)
      payload.report = payload.report_pdf_path;
    log(data, targetLabId, session?.email || role, key, payload);
    if (insert && index < 0) rows.push(payload);
    else if (!insert && index >= 0) rows[index] = { ...rows[index], ...payload };
    else throw Error("Data changed. Refresh and retry.");
    write(data);
    return;
  }

  const supa = await db();
  if (key === "bookings" && (await staffSession(targetLabId)) === "collector")
    return unwrap(
      await supa.rpc("collect_job", {
        job: record.id,
        method: record.payment || null,
      }),
    );

  // Strip client-only alias keys before Supabase writes
  const dbRecord = { ...record, lab_id: targetLabId };
  if (key === "bookings") {
    if ("report" in dbRecord && dbRecord.report_pdf_path === undefined)
      dbRecord.report_pdf_path = dbRecord.report;
    if ("prescription" in dbRecord && dbRecord.prescription_path === undefined)
      dbRecord.prescription_path = dbRecord.prescription;
    delete dbRecord.report;
    delete dbRecord.prescription;
  }

  const table = supa.from(names[key]);
  let query = insert
    ? table.insert(dbRecord)
    : table.update(dbRecord).eq("id", dbRecord.id).eq("lab_id", targetLabId);
  if (!insert && dbRecord.revision)
    query = query.eq("revision", dbRecord.revision - 1);
  unwrap(await query.select("id").single());
}

export async function changeStock(id, delta, labId) {
  const targetLabId = labId || getSelectedLabId();
  if (!targetLabId) throw Error("Lab context missing.");
  if (!local)
    return unwrap(
      await (await db()).rpc("adjust_stock", {
        target_lab_id: targetLabId,
        kit: id,
        delta,
      }),
    );
  const kit = read().inventory.find(
    (i) => i.lab_id === targetLabId && i.id === id,
  );
  if (!kit) throw Error("Inventory kit not found.");
  return save(
    "inventory",
    { id, current_stock: Math.max(0, kit.current_stock + delta) },
    false,
    targetLabId,
  );
}

// ============================================================================
// Public Customer Booking, Slot Capacity, Tracking & Direct PDF Delivery
// ============================================================================

export async function createBooking(input, labId) {
  if (local) {
    const data = read();
    const lab = resolveLab(data, labId);
    if (!lab || !lab.is_active) throw Error("Lab not found or inactive.");
    const labTests = data.tests.filter((t) => t.lab_id === lab.id);
    const prefix = lab.slug === "citycare-demo" ? "CC" : "TV";
    const booking = makeBooking(input, labTests, {
      lab_id: lab.id,
      prefix,
      home_fee_free_above: lab.home_fee_free_above,
      home_fee_amount: lab.home_fee_amount,
    });
    if (booking.date)
      checkSlot(
        {
          zones: lab.zones,
          bookings: data.bookings.filter((b) => b.lab_id === lab.id),
        },
        booking,
      );
    log(data, lab.id, "patient", "bookings", {
      id: booking.id,
      status: booking.status,
    });
    data.bookings.unshift(booking);
    write(data);
    return booking;
  }

  try {
    return await request("patient", { action: "book", input, labId });
  } catch (err) {
    // Allow direct anon INSERT fallback when no prescription upload is needed
    // and /api/patient service key is not configured.
    if (input.prescription) throw err;
    const supa = await db();
    const targetLabId = labId || getSelectedLabId();
    const lab = unwrap(
      await supa
        .from("public_labs")
        .select(PUBLIC_LAB_COLUMNS)
        .eq("id", targetLabId)
        .single(),
    );
    const tests = unwrap(
      await supa
        .from("tests_catalog")
        .select("*")
        .eq("lab_id", targetLabId)
        .eq("active", true),
    );
    const booking = makeBooking(input, tests, {
      lab_id: targetLabId,
      home_fee_free_above: lab.home_fee_free_above,
      home_fee_amount: lab.home_fee_amount,
    });
    delete booking.prescription;
    delete booking.report;
    // Never call .select() on anonymous bookings INSERT (RLS forbids anon SELECT).
    unwrap(await supa.from("bookings").insert(booking));
    return booking;
  }
}

export async function trackBookingByLab(labSlug, bookingCode, phoneLast4) {
  const cleanSlug = normalizeSlug(labSlug);
  const cleanCode = String(bookingCode || "")
    .trim()
    .toUpperCase();
  const cleanLast4 = String(phoneLast4 || "").trim();
  if (!cleanSlug) throw Error("Lab not specified.");
  if (!cleanCode) throw Error("Enter your booking code.");
  if (!/^\d{4}$/.test(cleanLast4))
    throw Error("Enter the last 4 digits of your registered mobile number.");

  if (local) {
    const data = read();
    const lab = data.labs.find(
      (l) => l.slug.toLowerCase() === cleanSlug && l.is_active !== false,
    );
    if (!lab) return [];
    return data.bookings
      .filter(
        (b) =>
          b.lab_id === lab.id &&
          (String(b.booking_code || b.id).toUpperCase() === cleanCode ||
            b.id.toUpperCase() === cleanCode) &&
          b.phone.slice(-4) === cleanLast4,
      )
      .map(({ id, booking_code, status, date, slot, mode, family, report_pdf_path, report, created_at }) => ({
        id,
        booking_code: booking_code || id,
        status,
        date,
        slot,
        mode,
        count: family?.length || 1,
        report_ready: status === "report_ready" && Boolean(report_pdf_path || report),
        created_at,
      }));
  }

  const supa = await db();
  return unwrap(
    await supa.rpc("track_public_booking", {
      p_lab_slug: cleanSlug,
      p_booking_code: cleanCode,
      p_phone_last4: cleanLast4,
    }),
  );
}

export async function track(query, labId) {
  if (!local) return request("patient", { action: "track", query, labId });
  const data = read();
  const lab = labId ? data.labs.find((l) => l.id === labId) : null;
  return data.bookings
    .filter(
      (b) =>
        (!lab || b.lab_id === lab.id) &&
        [b.phone, b.id, b.booking_code].includes(query),
    )
    .map(({ id, booking_code, status, date, slot, mode, pin, family }) => ({
      id,
      booking_code: booking_code || id,
      status,
      date,
      slot,
      mode,
      pin,
      count: family?.length || 1,
    }));
}

export async function availability(pin, date, labId) {
  if (local) {
    const data = read();
    const lab = resolveLab(data, labId);
    if (!lab) throw Error("Lab not found.");
    if (!Object.keys(lab.zones || {}).length) return [4, 4, 4, 4];
    return vacancies(
      lab.zones,
      data.bookings.filter((b) => b.lab_id === lab.id),
      pin,
      date,
    );
  }
  const supa = await db();
  const targetLabId = labId || getSelectedLabId();
  try {
    return await request("patient", {
      action: "slots",
      pin,
      date,
      labId: targetLabId,
    });
  } catch {
    const lab = unwrap(
      await supa
        .from("public_labs")
        .select("slug,zones")
        .eq("id", targetLabId)
        .single(),
    );
    if (!lab?.zones || !Object.keys(lab.zones).length) return [4, 4, 4, 4];
    return unwrap(
      await supa.rpc("get_slot_availability", {
        p_lab_slug: lab.slug,
        p_pin: pin,
        p_date: date,
      }),
    );
  }
}

const otps = new Map();
export async function sendOTP(id, labId) {
  if (!local) return request("patient", { action: "send_otp", id, labId });
  const exists = read().bookings.some(
    (b) => b.id === id && (!labId || b.lab_id === labId),
  );
  if (!exists) throw Error("Check booking ID.");
  const code = String(
    100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000),
  );
  otps.set(id, { code, expires: Date.now() + 300000, tries: 5 });
  return { code };
}
function verify(id, code) {
  const challenge = otps.get(id);
  if (
    !challenge ||
    Date.now() > challenge.expires ||
    challenge.tries-- <= 0 ||
    code !== challenge.code
  )
    throw Error("Invalid or expired OTP.");
  otps.delete(id);
}

export async function moveBooking(id, code, form, labId) {
  if (!local)
    return request("patient", {
      ...form,
      id,
      code,
      labId,
      action: "reschedule",
    });
  const data = read();
  const b = data.bookings.find(
    (row) => row.id === id && (!labId || row.lab_id === labId),
  );
  if (!b || !canMove(b)) throw Error("Collection already started.");
  if (b.date === form.date && b.slot === form.slot)
    throw Error("Choose a different slot.");
  const lab = data.labs.find((l) => l.id === b.lab_id);
  const patch = {
    date: form.date,
    slot: form.slot,
    pin: b.pin || form.pin,
    collector: null,
    status: "confirmed",
  };
  checkSlot(
    {
      zones: lab?.zones || {},
      bookings: data.bookings.filter((row) => row.lab_id === b.lab_id),
    },
    { ...b, ...patch },
  );
  verify(id, code);
  Object.assign(b, patch);
  log(data, b.lab_id, "patient", "reschedule", { id, ...patch });
  write(data);
}

export async function downloadReport(id, code, member = 0, labId) {
  let booking;
  let labName = "TruVitals Diagnostics";
  if (local) {
    verify(id, code);
    const data = read();
    booking = data.bookings.find(
      (b) =>
        b.id === id &&
        (!labId || b.lab_id === labId) &&
        b.status === "report_ready",
    );
    if (booking) {
      const lab = data.labs.find((l) => l.id === booking.lab_id);
      if (lab) labName = lab.lab_name;
      const pdfRef = booking.family?.length
        ? booking.reports?.[member]
        : booking.report_pdf_path || booking.report;
      booking = { ...booking, report: pdfRef };
    }
  } else
    booking = await request("patient", {
      action: "report",
      id,
      code,
      member,
      labId,
    });
  if (!booking?.report) throw Error("Check report status.");
  const blob =
    booking.report === "demo"
      ? new Blob([samplePDF(labName, booking.booking_code || id)], {
          type: "application/pdf",
        })
      : await fetch(booking.report).then((r) => {
          if (!r.ok) throw Error("Download failed. Retry.");
          return r.blob();
        });
  download(blob, id + (member ? "-" + (member + 1) : "") + ".pdf");
}

export const asDataURL = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error("Could not read file."));
    reader.readAsDataURL(file);
  });

export async function photo(file) {
  if (!file?.type.startsWith("image/") || file.size > 25000000)
    throw Error("Choose a photo up to 25 MB.");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  for (let size = 2000; size >= 300; size *= 0.78) {
    const ratio = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
    canvas.width = bitmap.width * ratio;
    canvas.height = bitmap.height * ratio;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82),
    );
    if (blob && blob.size <= 400000) {
      bitmap.close();
      return asDataURL(blob);
    }
  }
  bitmap.close();
  throw Error("Could not compress this image.");
}

export async function prescriptionURL(path) {
  if (!path) return "";
  if (local || path.startsWith("data:")) return path;
  return unwrap(
    await (await db()).storage.from("prescriptions").createSignedUrl(path, 600),
  ).signedUrl;
}

export async function uploadPDF(booking, file, member = 0, labId) {
  if (
    !file ||
    (await file.slice(0, 5).text()) !== "%PDF-" ||
    file.size > 10485760
  )
    throw Error("Select a valid PDF up to 10 MB.");
  const targetLabId = labId || booking.lab_id || getSelectedLabId();
  if (!targetLabId) throw Error("Lab context missing.");
  const reportPath = local
    ? await asDataURL(file)
    : targetLabId + "/" + booking.id + "/" + uid() + ".pdf";
  const bucket = local ? null : (await db()).storage.from("reports");
  if (bucket)
    unwrap(
      await bucket.upload(reportPath, file, { contentType: "application/pdf" }),
    );
  try {
    const reports = { ...booking.reports, [member]: reportPath };
    const complete =
      !booking.family?.length || booking.family.every((_, i) => reports[i]);
    await save(
      "bookings",
      {
        id: booking.id,
        lab_id: targetLabId,
        reports,
        ...(complete
          ? { report_pdf_path: reports[0], status: "report_ready" }
          : {}),
      },
      false,
      targetLabId,
    );
  } catch (err) {
    if (bucket) await bucket.remove([reportPath]);
    throw err;
  }
  const previous =
    booking.reports?.[member] ||
    (!member && (booking.report_pdf_path || booking.report));
  if (bucket && previous && previous !== "demo")
    await bucket.remove([previous]);
}

export function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

// ============================================================================
// Internal Staff / Owner Telegram Bot Alerts (Phase 1)
// ============================================================================

async function telegramRequest(method, path, body) {
  const headers = { "Content-Type": "application/json" };
  if (!local) {
    const token = (await (await db()).auth.getSession()).data.session
      ?.access_token;
    if (token) headers.Authorization = "Bearer " + token;
  }
  const res = await fetch(apiUrl(path), {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.headers.get("content-type")?.includes("json")) {
    throw Error("Telegram service unavailable. Check API configuration.");
  }
  const result = await res.json();
  if (!res.ok) {
    const err = Error(result.error || "Telegram request failed.");
    err.payload = result;
    throw err;
  }
  return result;
}

export async function listTelegramLinks(labId) {
  const targetLabId = labId || getSelectedLabId();
  if (local) {
    const data = read();
    return {
      botUsername: TELEGRAM_BOT_USERNAME || "YourTruVitalsBot",
      links: (data.telegram_links || []).filter(
        (l) => l.lab_id === targetLabId && l.is_active !== false,
      ),
      localDemo: true,
    };
  }
  const qs = targetLabId ? `?labId=${encodeURIComponent(targetLabId)}` : "";
  return telegramRequest("GET", "telegram/link-code" + qs);
}

export async function generateTelegramLinkCode(labId) {
  const targetLabId = labId || getSelectedLabId();
  if (local) {
    const num = 1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000);
    return {
      code: "TVL-" + num,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      botUsername: TELEGRAM_BOT_USERNAME || "YourTruVitalsBot",
      localDemo: true,
    };
  }
  return telegramRequest("POST", "telegram/link-code", { labId: targetLabId });
}

export async function disconnectTelegramLink(labId, linkId) {
  const targetLabId = labId || getSelectedLabId();
  if (local) {
    const data = read();
    const row = (data.telegram_links || []).find(
      (l) => l.id === linkId && l.lab_id === targetLabId,
    );
    if (row) {
      row.is_active = false;
      write(data);
    }
    return { ok: true, disconnectedId: linkId };
  }
  return telegramRequest("DELETE", "telegram/link-code", {
    labId: targetLabId,
    linkId,
  });
}
