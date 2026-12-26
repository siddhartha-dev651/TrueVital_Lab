const cleanUrl = (value) =>
  String(value || "")
    .trim()
    .replace(/\/+$/, "");

export const SUPABASE_URL = cleanUrl(import.meta.env.VITE_SUPABASE_URL);
export const SUPABASE_ANON_KEY = String(
  import.meta.env.VITE_SUPABASE_ANON_KEY || "",
).trim();
export const PUBLIC_SITE_URL = cleanUrl(import.meta.env.VITE_PUBLIC_SITE_URL);
export const API_BASE_URL = cleanUrl(import.meta.env.VITE_API_BASE_URL);
export const TELEGRAM_BOT_USERNAME = String(
  import.meta.env.VITE_TELEGRAM_BOT_USERNAME || "",
)
  .trim()
  .replace(/^@/, "");

export const isLocalMode = !SUPABASE_URL || !SUPABASE_ANON_KEY;

export function apiUrl(path) {
  const cleanPath = String(path || "").replace(/^\/+/, "");
  return API_BASE_URL
    ? `${API_BASE_URL}/api/${cleanPath}`
    : `/api/${cleanPath}`;
}

export function publicOrigin() {
  return (
    PUBLIC_SITE_URL ||
    (typeof window !== "undefined" ? window.location.origin : "")
  );
}
