import { createClient } from "@supabase/supabase-js";

const hits = new Map();

const normalizeOrigin = (value) =>
  String(value || "")
    .trim()
    .replace(/\/+$/, "");

function allowedOrigins(req) {
  const set = new Set([
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://localhost",
    "capacitor://localhost",
  ]);
  for (const raw of [
    process.env.VITE_PUBLIC_SITE_URL,
    process.env.PUBLIC_SITE_URL,
    ...(process.env.ALLOWED_ORIGINS || "").split(","),
  ]) {
    const clean = normalizeOrigin(raw);
    if (clean) set.add(clean);
  }
  if (process.env.VERCEL_URL) {
    set.add("https://" + normalizeOrigin(process.env.VERCEL_URL));
  }
  const host = req.headers?.host;
  if (host) {
    set.add("https://" + host);
    set.add("http://" + host);
  }
  return set;
}

export function applyCors(req, res) {
  res.setHeader("Vary", "Origin");
  const origin = normalizeOrigin(req.headers?.origin);
  if (origin && allowedOrigins(req).has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization",
  );
}

export function checkRateLimit(req, res, group, max = 20) {
  const ip =
    (process.env.VERCEL && req.headers["x-vercel-forwarded-for"]) ||
    req.socket?.remoteAddress ||
    "unknown";
  const key = group + "-" + ip,
    now = Date.now();
  if (hits.size > 2000)
    for (const [k, v] of hits) if (v.end < now) hits.delete(k);
  if (!hits.has(key) || hits.get(key).end < now)
    hits.set(key, { count: 0, end: now + 60000 });
  if (++hits.get(key).count > max) {
    res
      .status(429)
      .json({ error: "Too many attempts. Try again in a minute." });
    return false;
  }
  return true;
}

export function permit(req, res, group, max = 20) {
  res.setHeader("Cache-Control", "private, no-store");
  applyCors(req, res);

  if (req.method === "OPTIONS") {
    res.status(204).end
      ? res.status(204).end()
      : res.status(204).json({});
    return false;
  }
  if (
    req.method !== "POST" ||
    !req.headers["content-type"]?.startsWith("application/json")
  ) {
    res.status(400).json({ error: "POST JSON required." });
    return false;
  }
  return checkRateLimit(req, res, group, max);
}

export function serverDB() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key
    ? createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;
}

export async function authorized(req, db, labId) {
  if (!db || !req.headers.authorization?.startsWith("Bearer ")) return false;
  const { data, error } = await db.auth.getUser(
    req.headers.authorization.slice(7),
  );
  if (error || !data.user) return false;
  if (labId) {
    const { data: member } = await db
      .from("lab_members")
      .select("role")
      .eq("lab_id", labId)
      .eq("user_id", data.user.id)
      .eq("is_active", true)
      .maybeSingle();
    return Boolean(member && ["owner", "reception"].includes(member.role));
  }
  return ["owner", "reception", "staff"].includes(
    data.user.app_metadata?.role,
  );
}

export async function activeCatalog(db, labId) {
  let query = db.from("tests_catalog").select("*").eq("active", true);
  if (labId) query = query.eq("lab_id", labId);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
