import { useEffect, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import {
  Copy,
  MessageCircle,
  Download,
  Printer,
  ExternalLink,
  AlertTriangle,
  QrCode,
  Phone,
  MapPin,
} from "lucide-react";
import { useLab, labBookingUrl } from "./ui";
import { download } from "./lib/dataService";

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function wrapLines(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? line + " " + word : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = candidate;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export default function QrStandee() {
  const { lab, notify } = useLab();
  const qrCanvasRef = useRef(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const [exporting, setExporting] = useState(false);

  const bookingUrl = labBookingUrl(lab.slug);
  const phone = lab.phone || lab.whatsapp_number;
  const logoSrc = !logoFailed && lab.logo_url ? lab.logo_url : "/mark.svg";

  useEffect(() => {
    setLogoFailed(false);
  }, [lab.logo_url]);

  useEffect(() => {
    const cleanup = () => document.body.classList.remove("print-standee");
    window.addEventListener("afterprint", cleanup);
    return () => {
      cleanup();
      window.removeEventListener("afterprint", cleanup);
    };
  }, []);

  async function copyLink() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(bookingUrl);
      } else {
        const el = document.createElement("textarea");
        el.value = bookingUrl;
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        el.remove();
      }
      notify("Booking link copied");
    } catch {
      notify("Could not copy automatically. Select and copy the link.");
    }
  }

  function printStandee() {
    document.body.classList.add("print-standee");
    window.print();
    setTimeout(() => document.body.classList.remove("print-standee"), 1000);
  }

  async function downloadPng() {
    const sourceQr = qrCanvasRef.current;
    if (!sourceQr) return notify("QR code is still rendering. Please retry.");
    setExporting(true);
    try {
      const W = 1080;
      const H = 1520;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");

      // Background
      ctx.fillStyle = "#FFFBF5";
      ctx.fillRect(0, 0, W, H);

      // Card container
      roundRect(ctx, 56, 56, W - 112, H - 112, 42);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#FED7AA";
      ctx.stroke();

      // Top Kesariya accent header band
      ctx.save();
      roundRect(ctx, 56, 56, W - 112, 270, 42);
      ctx.clip();
      ctx.fillStyle = "#EA580C";
      ctx.fillRect(56, 56, W - 112, 270);
      ctx.fillStyle = "#C2410C";
      ctx.fillRect(56, 304, W - 112, 22);
      ctx.restore();

      // Logo circle or image
      let logoDrawn = false;
      try {
        const img = await loadImage(logoSrc);
        roundRect(ctx, W / 2 - 58, 92, 116, 116, 26);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.drawImage(img, W / 2 - 46, 104, 92, 92);
        logoDrawn = true;
      } catch {
        logoDrawn = false;
      }
      if (!logoDrawn) {
        roundRect(ctx, W / 2 - 58, 92, 116, 116, 26);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.fillStyle = "#EA580C";
        ctx.font = "800 50px Manrope, Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const initials = lab.lab_name
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0] || "")
          .join("")
          .toUpperCase();
        ctx.fillText(initials || "TV", W / 2, 152);
      }

      // Lab Name
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.font = "800 52px Manrope, Arial, sans-serif";
      const nameLines = wrapLines(ctx, lab.lab_name, W - 200, 1);
      ctx.fillText(nameLines[0] || lab.lab_name, W / 2, 270);

      // Headline
      ctx.fillStyle = "#1C1917";
      ctx.font = "800 44px Manrope, Arial, sans-serif";
      const headLines = wrapLines(
        ctx,
        "Scan to View Test Rates & Book Home Collection",
        W - 210,
        2,
      );
      headLines.forEach((line, i) => ctx.fillText(line, W / 2, 412 + i * 56));

      // Sub-note
      ctx.fillStyle = "#57534E";
      ctx.font = "600 26px Manrope, Arial, sans-serif";
      ctx.fillText(
        lab.tagline || "Instant rates, home slots & direct PDF report tracking",
        W / 2,
        526,
      );

      // QR frame (pure black matrix on pure white for 100% reliable scanning)
      const qrBox = 540;
      const qrX = (W - qrBox) / 2;
      const qrY = 566;
      roundRect(ctx, qrX, qrY, qrBox, qrBox, 32);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#F97316";
      ctx.stroke();

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sourceQr, qrX + 34, qrY + 34, qrBox - 68, qrBox - 68);
      ctx.imageSmoothingEnabled = true;

      // Explicit Not-a-UPI warning pill (semantic red)
      roundRect(ctx, W / 2 - 330, 1142, 660, 68, 34);
      ctx.fillStyle = "#FEF2F2";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#FECACA";
      ctx.stroke();
      ctx.fillStyle = "#DC2626";
      ctx.font = "800 26px Manrope, Arial, sans-serif";
      ctx.fillText("BOOKING QR ONLY · NOT A UPI PAYMENT QR", W / 2, 1185);

      // Contact info
      ctx.fillStyle = "#1C1917";
      ctx.font = "800 38px Manrope, Arial, sans-serif";
      ctx.fillText("Call / WhatsApp: +91 " + phone, W / 2, 1280);

      if (lab.address || lab.city) {
        ctx.fillStyle = "#57534E";
        ctx.font = "600 26px Manrope, Arial, sans-serif";
        const addr = [lab.address, lab.city].filter(Boolean).join(", ");
        const addrLines = wrapLines(ctx, addr, W - 200, 1);
        ctx.fillText(addrLines[0], W / 2, 1328);
      }

      ctx.fillStyle = "#C2410C";
      ctx.font = "700 24px Manrope, Arial, sans-serif";
      const urlLines = wrapLines(ctx, bookingUrl, W - 180, 1);
      ctx.fillText(urlLines[0], W / 2, 1386);

      ctx.fillStyle = "#78716C";
      ctx.font = "600 20px Manrope, Arial, sans-serif";
      ctx.fillText(
        "Direct PDF report delivery only · Powered by TruVitals",
        W / 2,
        1436,
      );

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw Error("Could not export PNG.");
      download(blob, lab.slug + "-qr-standee.png");
      notify("QR Poster PNG downloaded");
    } catch (e) {
      notify(e.message || "Could not export QR poster");
    } finally {
      setExporting(false);
    }
  }

  const shareMessage =
    `Namaste from ${lab.lab_name}!\n` +
    `View test rates, health packages, and book home sample collection here:\n` +
    `${bookingUrl}\n` +
    `Call / WhatsApp: +91 ${phone}`;

  return (
    <div className="standeeWrap">
      <div className="card stack">
        <div>
          <h2>My QR &amp; Booking Link</h2>
          <p>
            Place this standee at your lab reception desk or share your link on
            WhatsApp so patients can browse rates, book home visits, and track
            samples directly.
          </p>
        </div>

        <label>
          Public Lab Booking URL
          <div className="row">
            <input
              readOnly
              value={bookingUrl}
              onFocus={(e) => e.target.select()}
            />
            <a
              className="outline shrink-0"
              href={bookingUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink />
              Open
            </a>
          </div>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" className="primary" onClick={copyLink}>
            <Copy />
            Copy Link
          </button>
          <a
            className="whatsapp-btn"
            target="_blank"
            rel="noopener noreferrer"
            href={"https://wa.me/?text=" + encodeURIComponent(shareMessage)}
          >
            <MessageCircle />
            Share on WhatsApp
          </a>
          <button
            type="button"
            className="outline"
            disabled={exporting}
            onClick={downloadPng}
          >
            <Download />
            {exporting ? "Exporting…" : "Download QR Poster PNG"}
          </button>
          <button type="button" className="outline" onClick={printStandee}>
            <Printer />
            Print Standee
          </button>
        </div>

        <div className="hint stack">
          <b className="row">
            <QrCode /> Counter Standee Tips
          </b>
          <small>
            • Print on A5 or A4 cardstock and keep it in an acrylic stand at the
            reception counter.
          </small>
          <small>
            • Patients can also track samples directly at{" "}
            <b>/l/{lab.slug}#track</b>.
          </small>
          <small>
            • This is strictly a <b>Booking QR</b> — payment UPI QR codes are
            generated separately on each patient bill.
          </small>
        </div>
      </div>

      <article className="standee" aria-label="Printable Counter Standee">
        <div className="standeeHead">
          <img
            src={logoSrc}
            alt=""
            onError={() => setLogoFailed(true)}
            className="standeeLogo"
          />
          <h2>{lab.lab_name}</h2>
          {(lab.city || lab.address) && (
            <small>
              {[lab.address, lab.city].filter(Boolean).join(", ")}
            </small>
          )}
        </div>

        <div className="standeeBody">
          <h3>Scan to View Test Rates &amp; Book Home Collection</h3>
          <div className="qrFrame">
            <QRCodeCanvas
              ref={qrCanvasRef}
              value={bookingUrl}
              fgColor="#111827"
              bgColor="#FFFFFF"
              size={640}
              level="H"
              marginSize={2}
              style={{ width: 224, height: 224, display: "block" }}
            />
          </div>
          <div className="qrWarning">
            <AlertTriangle />
            <span>Booking QR Only · Not a UPI Payment QR</span>
          </div>
          <div className="standeeContact">
            <b className="row justify-center">
              <Phone /> +91 {phone}
            </b>
            {lab.city && (
              <small className="row justify-center">
                <MapPin /> {lab.city}
              </small>
            )}
            <small className="standeeUrl">{bookingUrl}</small>
          </div>
          <small className="text-stone-500">
            Direct PDF report delivery only · Powered by TruVitals
          </small>
        </div>
      </article>
    </div>
  );
}
