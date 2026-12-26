import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { Buffer } from "node:buffer";
import patient from "./api/patient.js";
import ai from "./api/ai.js";
import reportAccess from "./api/report-access.js";
import uploadPrescription from "./api/upload-prescription.js";
import telegramLinkCode from "./api/telegram/link-code.js";
import telegramWebhook from "./api/telegram/webhook.js";

function routes(server) {
  for (const [route, handler] of Object.entries({
    ai,
    patient,
    "report-access": reportAccess,
    "upload-prescription": uploadPrescription,
    "telegram/link-code": telegramLinkCode,
    "telegram/webhook": telegramWebhook,
  })) {
    server.middlewares.use("/api/" + route, async (req, res) => {
      res.status = (code) => {
        res.statusCode = code;
        return res;
      };
      res.json = (obj) => {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(obj));
      };
      try {
        const parsedUrl = new URL(req.url || "/", "http://localhost");
        req.query = Object.fromEntries(parsedUrl.searchParams.entries());
        const chunks = [];
        let size = 0;
        for await (const c of req) {
          size += c.length;
          if (size > 600000)
            return res.status(413).json({ error: "Request too large." });
          chunks.push(c);
        }
        const rawBody = Buffer.concat(chunks).toString();
        req.body = rawBody ? JSON.parse(rawBody) : {};
        await handler(req, res);
      } catch {
        res.status(400).json({ error: "Cannot process request." });
      }
    });
  }
}
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  for (const name of [
    "VITE_SUPABASE_URL",
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "VITE_PUBLIC_SITE_URL",
    "ALLOWED_ORIGINS",
    "GEMINI_API_KEY",
    "GEMINI_MODEL",
    "TWILIO_ACCOUNT_SID",
    "TWILIO_AUTH_TOKEN",
    "TWILIO_VERIFY_SERVICE_SID",
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_WEBHOOK_SECRET",
    "VITE_TELEGRAM_BOT_USERNAME",
  ])
    if (env[name]) process.env[name] = env[name];
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "truvitals-api",
        configureServer: routes,
        configurePreviewServer: routes,
      },
    ],
  };
});
