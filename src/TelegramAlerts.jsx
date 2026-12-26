import { useCallback, useEffect, useState } from "react";
import { Send, Copy, Unlink, RefreshCw, Clock3 } from "lucide-react";
import { useLab, Spin } from "./ui";
import {
  local,
  listTelegramLinks,
  generateTelegramLinkCode,
  disconnectTelegramLink,
} from "./lib/dataService";
import { TELEGRAM_BOT_USERNAME } from "./lib/env";

function formatRemaining(expiresAt) {
  if (!expiresAt) return "";
  const ms = Math.max(0, new Date(expiresAt).getTime() - Date.now());
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = String(totalSec % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export default function TelegramAlerts() {
  const { lab, notify, staff } = useLab();
  const [links, setLinks] = useState([]);
  const [botUsername, setBotUsername] = useState(TELEGRAM_BOT_USERNAME);
  const [codeInfo, setCodeInfo] = useState(null);
  const [remaining, setRemaining] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadLinks = useCallback(async () => {
    if (!lab?.id) return;
    setLoading(true);
    try {
      const res = await listTelegramLinks(lab.id);
      setLinks(res.links || []);
      if (res.botUsername) setBotUsername(res.botUsername);
    } catch (e) {
      notify(e.message || "Could not load Telegram links");
    } finally {
      setLoading(false);
    }
  }, [lab?.id, notify]);

  useEffect(() => {
    loadLinks();
  }, [loadLinks]);

  useEffect(() => {
    if (!codeInfo?.expiresAt) {
      setRemaining("");
      return;
    }
    const tick = () => setRemaining(formatRemaining(codeInfo.expiresAt));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [codeInfo?.expiresAt]);

  async function onGenerate() {
    if (busy || !lab?.id) return;
    setBusy(true);
    try {
      const res = await generateTelegramLinkCode(lab.id);
      setCodeInfo(res);
      if (res.botUsername) setBotUsername(res.botUsername);
      notify("Connect code generated (valid for 10 min)");
    } catch (e) {
      notify(e.message || "Could not generate code");
    } finally {
      setBusy(false);
    }
  }

  async function onCopy(text) {
    try {
      await navigator.clipboard.writeText(text);
      notify("Copied to clipboard");
    } catch {
      notify("Select and copy the code manually");
    }
  }

  async function onDisconnect(linkId) {
    if (busy || !lab?.id) return;
    setBusy(true);
    try {
      await disconnectTelegramLink(lab.id, linkId);
      notify("Telegram account disconnected");
      await loadLinks();
    } catch (e) {
      notify(e.message || "Could not disconnect Telegram");
    } finally {
      setBusy(false);
    }
  }

  const displayBot = botUsername || "YourTruVitalsBot";
  const expired = remaining === "0:00";

  return (
    <section className="card stack">
      <div className="between flex-wrap">
        <div className="row">
          <Send className="kesariya" />
          <h2>Telegram Alerts</h2>
        </div>
        <button
          type="button"
          className="icon"
          aria-label="Refresh linked Telegram accounts"
          disabled={loading || busy}
          onClick={loadLinks}
        >
          <RefreshCw />
        </button>
      </div>
      <p>
        Get instant booking alerts and run <code>/today</code> or{" "}
        <code>/pending</code> directly inside Telegram (internal staff &amp;
        owner only).
      </p>
      {local && (
        <small className="badge">
          Local demo preview · Live bot delivery requires Supabase + Vercel
          Telegram env vars
        </small>
      )}

      <div className="row flex-wrap">
        <button
          type="button"
          className="primary"
          disabled={busy}
          onClick={onGenerate}
        >
          {busy ? <Spin /> : <Send />}
          Generate Connect Code
        </button>
      </div>

      {codeInfo && (
        <div className="hint stack">
          <div className="between flex-wrap">
            <div>
              <small>One-time connect code</small>
              <h3 className="select-all kesariya">{codeInfo.code}</h3>
            </div>
            <div className="row">
              <span className="badge">
                <Clock3 />
                {expired ? "Expired" : `${remaining} left`}
              </span>
              <button
                type="button"
                className="outline"
                onClick={() => onCopy(`/link ${codeInfo.code}`)}
              >
                <Copy />
                Copy
              </button>
            </div>
          </div>
          <small>
            Open <b>@{displayBot}</b> on Telegram and send:{" "}
            <code className="select-all">/link {codeInfo.code}</code>
          </small>
          <small>Valid for 10 minutes and usable once only.</small>
        </div>
      )}

      <div className="stack">
        <h3>Linked Telegram Accounts ({links.length})</h3>
        {loading ? (
          <Spin />
        ) : !links.length ? (
          <p>No Telegram accounts linked to {lab?.lab_name} yet.</p>
        ) : (
          links.map((item) => (
            <div
              className="between flex-wrap border-b border-orange-100 pb-2 gap-2"
              key={item.id}
            >
              <div>
                <b>
                  {item.telegram_first_name || "Telegram User"}
                  {item.telegram_username ? ` (@${item.telegram_username})` : ""}
                </b>
                <p>
                  <span className="capitalize">{item.role}</span> · Chat{" "}
                  {item.telegram_user_id}
                </p>
              </div>
              <button
                type="button"
                className="outline red"
                disabled={busy}
                onClick={() => onDisconnect(item.id)}
              >
                <Unlink />
                Disconnect
              </button>
            </div>
          ))
        )}
      </div>
      {staff !== "owner" && (
        <small>
          Staff members can disconnect their own linked Telegram account.
        </small>
      )}
    </section>
  );
}
