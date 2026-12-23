import { SlotPicker } from "./Scheduling";
import { useState, useEffect, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Printer, Mic, Sparkles, CheckCircle2 } from "lucide-react";
import {
  useLab,
  useTask,
  Modal,
  Logo,
  WhatsApp,
  trackingLink,
  Price,
  Patient,
  Collection,
  TestPicker,
  emptyForm,
  Spin,
  schedule,
} from "./ui";
import { money, summary, snapshot, slots, today, available } from "./lib/model";
import {
  ai,
  local,
  createBooking,
  save,
  prescriptionURL,
} from "./lib/dataService";
import { parseNotes } from "./lib/finder";

export function Bill({ b, close }) {
  const { settings, lab } = useLab();
  const labName = lab?.lab_name || "TruVitals Diagnostics";
  const upiId = lab?.upi_id || settings.upi;
  const phone = lab?.phone || lab?.whatsapp_number || settings.phone;
  const { discount, fee } = summary(b.items, b.members, b.mode, lab);
  const upi =
    "upi://pay?pa=" +
    upiId +
    "&pn=" +
    encodeURIComponent(labName) +
    "&am=" +
    b.total +
    "&cu=INR";
  const trackUrl = trackingLink(b, lab?.slug);
  const message = [
    labName + " · Bill " + (b.booking_code || b.id),
    b.name,
    ...b.items.map(
      (t) =>
        t.name +
        " × " +
        (t.qty ?? b.members) +
        " " +
        money(t.price * (t.qty ?? b.members)),
    ),
    "Family discount −" + money(discount),
    "Collection " + money(fee),
    "Net " +
      money(b.total) +
      " · " +
      (b.paid ? "Paid by " + b.payment : "Pending · UPI " + upiId),
    "Track: " + trackUrl,
  ].join("\n");
  return (
    <Modal title="Patient bill" close={close}>
      <div className="bill stack">
        <Logo lab={lab} to={lab?.slug ? "/l/" + lab.slug : "/"} />
        <p>
          {lab?.tagline || "Accurate Reports. Zero Wait."}
          <br />
          {lab?.address ? lab.address + (lab.city ? ", " + lab.city : "") : ""}
          {lab?.address ? <br /> : null}
          Phone: +91 {phone}
          {lab?.whatsapp_number && lab.whatsapp_number !== phone
            ? " · WhatsApp: +91 " + lab.whatsapp_number
            : ""}
        </p>
        <h3>Invoice · {b.booking_code || b.id}</h3>
        <p>
          {b.name} · {b.phone}
          <br />
          {schedule(b)}
        </p>
        {b.items.map((t) => (
          <div className="between" key={t.id}>
            <span>
              {t.name} × {t.qty ?? b.members}
            </span>
            <b>{money(t.price * (t.qty ?? b.members))}</b>
          </div>
        ))}
        <Price items={b.items} members={b.members} mode={b.mode} lab={lab} />
        <b className={b.paid ? "row success" : ""}>
          {b.paid && <CheckCircle2 />}
          {b.paid ? "Paid via " + b.payment : "Payment pending"}
        </b>
        <div className="text-center">
          <QRCodeSVG
            className="mx-auto"
            value={upi}
            fgColor="#111827"
            bgColor="#FFFFFF"
            level="M"
            marginSize={4}
            size={180}
          />
          <p>UPI · {upiId}</p>
        </div>
      </div>
      <button className="primary" onClick={() => window.print()}>
        <Printer />
        Print / Save PDF
      </button>
      <WhatsApp phone={b.phone} text={message}>
        Share Bill on WhatsApp
      </WhatsApp>
    </Modal>
  );
}
export function Quick({ close, done }) {
  const { active, lab, refresh, notify } = useLab(),
    [run, busy] = useTask();
  const [value, set] = useState(emptyForm),
    [ids, select] = useState([]),
    [text, type] = useState(""),
    [source, label] = useState(""),
    [listening, listen] = useState(false);
  const speech = useRef();
  useEffect(() => () => speech.current?.abort(), []);
  const items = active.filter((t) => ids.includes(t.id));
  const total = summary(items, 1, value.mode, lab).total;
  function mic() {
    if (listening) {
      speech.current.stop();
      return;
    }
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech)
      return notify(
        "Speech recognition unavailable. Use Chrome on HTTPS or type the notes.",
      );
    const recognition = (speech.current = new Speech());
    recognition.lang = "en-IN";
    recognition.onresult = (e) => type(e.results[0][0].transcript);
    recognition.onerror = () =>
      notify("Voice input failed. Check microphone access or type your notes.");
    recognition.onend = () => listen(false);
    recognition.start();
    listen(true);
  }
  async function parse() {
    let draft;
    try {
      draft = await ai("quick_entry", text, {
        labId: lab?.id,
        labName: lab?.lab_name,
        catalog: active.map(({ id, name, prep, keywords, price }) => ({
          id,
          name,
          prep,
          keywords,
          price,
        })),
      });
      label("Gemini AI");
    } catch {
      draft = parseNotes(text, active);
      label("Local fallback");
    }
    const { ids, ...fields } = draft;
    set({ ...emptyForm(), ...fields });
    select(ids.filter((id) => active.some((t) => t.id === id)));
  }
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      const b = await createBooking(
        {
          ...value,
          age: Number(value.age),
          ids,
          total,
        },
        lab?.id,
      );
      await refresh();
      done();
      notify("Booking created · " + b.id);
    });
  };
  return (
    <Modal title="Quick Booking" wide close={() => !busy && close()}>
      <label>
        English or Hinglish booking notes
        <textarea
          value={text}
          onChange={(e) => type(e.target.value)}
          maxLength={800}
          placeholder="Ramesh Verma 42M 9876543210 CBC aur LFT kal subah 8 baje ghar se sample"
        />
      </label>
      <div className="row">
        <button className="outline" onClick={() => run(mic)}>
          <Mic />
          {listening ? "Stop" : "Dictate"}
        </button>
        <button
          className="primary"
          disabled={busy || !text.trim()}
          onClick={() => run(parse)}
        >
          <Sparkles />
          Auto-fill
        </button>
      </div>
      <p>
        {source
          ? source + " · Check all fields before saving."
          : local
            ? "Local parsing · Your browser may use an online speech service."
            : "Auto-fill may send notes to Gemini. Use only with consent."}
      </p>
      <form onSubmit={submit} className="stack">
        <Collection value={value} set={set} />
        <Patient value={value} set={set} />
        <b>Tests & packages</b>
        <TestPicker ids={ids} set={select} />
        <Price items={items} members={1} mode={value.mode} />
        <button className="primary" disabled={busy || !items.length}>
          Create Booking
        </button>
      </form>
    </Modal>
  );
}
export function Review({ b, close }) {
  const { active, lab, refresh } = useLab(),
    [run, busy] = useTask(),
    [src, set] = useState(""),
    [zoom, scale] = useState(1),
    [draft, label] = useState(false);
  const [ids, select] = useState(b.items.map((t) => t.id)),
    [form, change] = useState({
      address: b.address || "",
      pin: b.pin || "",
      mode: b.mode,
      date: b.date || "",
      slot: b.slot || "",
    });
  const items = active.filter((t) => ids.includes(t.id));
  const total = summary(items, b.members, b.mode, lab).total;
  const rxPath = b.prescription_path || b.prescription;
  const hasReport = Boolean(b.report_pdf_path || b.report);
  useEffect(() => {
    run(async () => set(await prescriptionURL(rxPath)));
  }, [rxPath]);
  function extract() {
    run(async () => {
      const data = await ai("prescription_extract", "", {
        id: b.id,
        labId: lab?.id,
      });
      select(data.ids);
      label(true);
    });
  }
  async function confirm() {
    if (!items.length) throw Error("Select the verified tests.");
    if (b.mode === "Home" && form.address.trim().length < 5)
      throw Error("Enter the collection address.");
    if (!form.date || !available(form.date, form.slot))
      throw Error("Choose an upcoming date and slot.");
    await save(
      "bookings",
      {
        id: b.id,
        items: snapshot(items),
        total,
        address: form.address,
        pin: form.pin || null,
        date: form.date,
        slot: form.slot,
      },
      false,
      lab?.id,
    );
    await refresh();
    close();
  }
  return (
    <Modal title="Prescription review" close={() => !busy && close()} wide>
      {src && (
        <>
          <div className="overflow-auto max-h-80">
            <img
              className="max-w-none"
              style={{ width: zoom * 100 + "%" }}
              src={src}
              alt="Patient prescription"
            />
          </div>
          <label>
            Zoom · {zoom}×
            <input
              type="range"
              min="1"
              max="4"
              step=".25"
              value={zoom}
              onChange={(e) => scale(e.target.value)}
            />
          </label>
        </>
      )}
      {busy && <Spin />}
      {!b.paid && !hasReport && (
        <>
          {local ? (
            <p>
              Local mode · Select tests manually. Vision extraction requires
              secure staff sign-in and Gemini.
            </p>
          ) : (
            <>
              <p>Send the prescription to Gemini only with consent.</p>
              <button className="outline" disabled={busy} onClick={extract}>
                <Sparkles />
                Extract tests with Gemini
              </button>
            </>
          )}
          {draft && (
            <b className="hint red">AI Draft — Staff Verification Required</b>
          )}
          <TestPicker ids={ids} set={select} />
          <h3>Estimated bill · {money(total)}</h3>
          <Schedule mode={b.mode} value={form} set={change} />
          <button
            className="primary"
            disabled={busy || !items.length}
            onClick={() => run(confirm, "Verified tests and slot saved")}
          >
            Verify & Save Booking
          </button>
        </>
      )}
    </Modal>
  );
}
function Schedule({ mode, value, set }) {
  return (
    <>
      {mode === "Home" && (
        <label>
          Full address
          <input
            value={value.address}
            onChange={(e) => set({ ...value, address: e.target.value })}
            maxLength={500}
          />
        </label>
      )}
      <SlotPicker compact value={value} set={set} />{" "}
    </>
  );
}
