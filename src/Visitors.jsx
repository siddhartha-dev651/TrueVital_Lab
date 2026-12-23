import { Access } from "./Scheduling";
import { Family } from "./Family";
import { familyItems } from "./lib/model";
import { useEffect, useState, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Trash2,
  ShoppingBag,
  CheckCircle2,
  Camera,
  ImagePlus,
  Download,
  Check,
  Search,
  Send,
  X,
  MessagesSquare,
  Headset,
} from "lucide-react";
import {
  useLab,
  useTask,
  Spin,
  Modal,
  Price,
  Stepper,
  Patient,
  Collection,
  emptyForm,
  WhatsApp,
  schedule,
  trackingLink,
} from "./ui";
import { money, stages, summary } from "./lib/model";
import {
  photo,
  createBooking,
  local,
  trackBookingByLab,
  track,
  downloadReport,
  requestReportAccess,
  ai,
} from "./lib/dataService";
import { reception, blocked } from "./lib/finder";

export function Tray({ items, close, toggle, booked }) {
  const [step, setStep] = useState(0),
    [value, set] = useState(emptyForm),
    [run, busy] = useTask();
  const { members, mode } = value;
  const { active, lab } = useLab();
  const freeAbove = lab?.home_fee_free_above ?? 500;
  const feeAmount = lab?.home_fee_amount ?? 100;
  const [profiles, edit] = useState([]),
    [remember, keep] = useState(false);
  const people = Array.from({ length: members }, (_, i) => ({
    name: "",
    age: "",
    gender: "",
    ids: items.map((t) => t.id),
    ...profiles[i],
    ...(i === 0
      ? { name: value.name, age: value.age, gender: value.gender }
      : {}),
  }));
  const lines = members > 1 ? familyItems(active, people) : items;
  const total = summary(lines, members, mode, lab).total;
  function submit(e) {
    e.preventDefault();
    run(async () => {
      if (!value.slot) throw Error("Choose a time slot.");
      const result = await createBooking(
        {
          people: people.map((p) => ({ ...p, age: Number(p.age) })),
          ...value,
          age: Number(value.age),
          total,
          ids: items.map((t) => t.id),
        },
        lab?.id,
      );
      if (remember) {
        try {
          localStorage.setItem(
            "tv.family." + (lab?.slug || "default") + "." + value.phone,
            JSON.stringify(
              people.map(({ name, age, gender }) => ({ name, age, gender })),
            ),
          );
        } catch {}
      }
      booked(result);
    });
  }
  return (
    <Modal
      title={
        step
          ? "Patient & collection details"
          : "Test Tray (" + items.length + ")"
      }
      drawer
      close={() => !busy && close()}
    >
      {!items.length ? (
        <div className="center stack">
          <ShoppingBag size={40} />
          <h3>Your tray is empty</h3>
          <button className="primary" onClick={close}>
            Browse catalog
          </button>
        </div>
      ) : !step ? (
        <>
          {items.map((t) => (
            <div key={t.id} className="between border-b border-orange-100 pb-3">
              <div>
                <b>{t.name}</b>
                <p>{t.prep}</p>
              </div>
              <div className="row">
                {money(t.price)}
                <button
                  aria-label={"Remove " + t.name}
                  className="icon"
                  onClick={() => toggle(t)}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
          ))}
          <Collection value={value} set={set} />
          {mode === "Home" && (
            <p>
              Free for orders of {money(freeAbove)} or more before discounts.
              Otherwise {money(feeAmount)}.
            </p>
          )}
          <div className="between">
            <b>Family Members</b>
            <Stepper
              label="members"
              value={members}
              min={1}
              max={5}
              set={(members) => set({ ...value, members })}
            />
          </div>
          <p>
            Choose tests for each member at checkout. Save 10% for two, 15% for
            three or more.
          </p>
          <Price items={lines} members={members} mode={mode} />
          <button className="primary" onClick={() => setStep(1)}>
            Continue to Booking <ArrowRight />
          </button>
        </>
      ) : (
        <form className="stack" onSubmit={submit}>
          <button type="button" className="textbtn" onClick={() => setStep(0)}>
            <ArrowLeft />
            Back to Tray
          </button>
          <Patient value={value} set={set} />
          <Family {...{ value, set, people, edit, remember, keep }} />
          <Price items={lines} members={members} mode={mode} />
          <button disabled={busy} className="primary">
            {busy ? <Spin /> : "Confirm Booking · " + money(total)}
          </button>
        </form>
      )}
    </Modal>
  );
}
export function Receipt({ booking: b, close, track }) {
  const { settings, lab } = useLab();
  const labName = lab?.lab_name || "TruVitals Diagnostics";
  const whatsapp = lab?.whatsapp_number || lab?.phone || settings.phone;
  return (
    <Modal title="Booking confirmed" close={close}>
      <CheckCircle2 size={48} className="success mx-auto" />
      <div className="text-center">
        <p>Booking ID</p>
        <h2 className="select-all">{b.booking_code || b.id}</h2>
      </div>
      <div className="price stack">
        <b>
          {b.name} · {b.phone}
        </b>
        <p>
          {b.mode === "Home" ? "Home collection" : "Lab visit"} · {schedule(b)}
        </p>
        {b.prescription_path || b.prescription ? (
          "Prescription received · Price pending"
        ) : (
          <>
            <p>
              {b.family?.length
                ? b.family.map((p, i) => (
                    <span key={i} className="block">
                      Member {i + 1} · {p.name} ·{" "}
                      {p.items.map((t) => t.name).join(", ")}
                    </span>
                  ))
                : b.items.map((t) => t.name).join(", ")}
            </p>
            <h3>
              {money(b.total)} · {b.payment}
            </h3>
          </>
        )}
      </div>
      <WhatsApp
        phone={whatsapp}
        text={
          "Namaste " +
          labName +
          "! Please confirm my booking " +
          (b.booking_code || b.id) +
          " · " +
          b.mode +
          " · " +
          (b.date ? schedule(b) : "Prescription uploaded") +
          " " +
          trackingLink(b, lab?.slug)
        }
      >
        Confirm on WhatsApp
      </WhatsApp>
      <button className="primary" onClick={track}>
        Track Sample
      </button>
    </Modal>
  );
}
export function Prescription({ close, booked }) {
  const { lab } = useLab();
  const [value, set] = useState(emptyForm),
    [image, setImage] = useState(""),
    [run, busy] = useTask();
  const choose = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file)
      run(async () => {
        setImage("");
        setImage(await photo(file));
      });
  };
  return (
    <Modal title="Upload Prescription" close={() => !busy && close()}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () =>
            booked(
              await createBooking({ ...value, prescription: image }, lab?.id),
            ),
          );
        }}
      >
        <p>
          Our staff will confirm the tests, total and collection time by phone.
        </p>
        <div className="pair">
          <label className="outline">
            <ImagePlus />
            Choose photo
            <input
              className="sr-only"
              type="file"
              accept="image/*"
              onChange={choose}
            />
          </label>
          <label className="outline">
            <Camera />
            Camera
            <input
              className="sr-only"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={choose}
            />
          </label>
        </div>
        {image && (
          <img
            alt="Prescription preview"
            src={image}
            className="max-h-44 mx-auto"
          />
        )}
        <Patient short value={value} set={set} />
        <button disabled={!image || busy} className="primary">
          {busy ? <Spin /> : "Submit Prescription"}
        </button>
      </form>
    </Modal>
  );
}
function Progress({ b, refresh, phoneLast4 }) {
  const { lab, notify } = useLab();
  const [run, busy] = useTask();
  const [member, setMember] = useState(0);
  const position = Object.keys(stages).indexOf(b.status);
  const directReady = Boolean(b.report_ready && phoneLast4 && lab?.slug);
  return (
    <article className="card stack">
      <h3>{b.booking_code || b.id}</h3>
      <p>{schedule(b)}</p>
      <ol className="timeline">
        {Object.values(stages).map((s, i) => (
          <li
            key={s}
            className={i <= position ? "done" : ""}
            aria-current={i === position ? "step" : undefined}
          >
            <span>{i <= position ? <Check /> : i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
      {directReady && (
        <div className="stack">
          {b.count > 1 && (
            <label>
              Report for
              <select
                value={member}
                onChange={(e) => setMember(Number(e.target.value))}
              >
                {Array.from({ length: b.count }, (_, i) => (
                  <option value={i} key={i}>
                    Member {i + 1} · Booking order
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await requestReportAccess({
                  labSlug: lab.slug,
                  bookingCode: b.booking_code || b.id,
                  phoneLast4,
                  member,
                });
                notify("PDF download started");
              })
            }
          >
            <Download />
            {busy ? "Preparing PDF…" : "Download Report PDF"}
          </button>
        </div>
      )}
      {!directReady && <Access b={b} refresh={refresh} />}
    </article>
  );
}
export function Tracker({ initial, close }) {
  const { lab } = useLab();
  const [codeInput, setCodeInput] = useState(initial || ""),
    [last4Input, setLast4Input] = useState(""),
    [query, search] = useState(
      initial ? { code: initial, last4: "" } : null,
    ),
    [rows, setRows] = useState(null),
    [error, setError] = useState(""),
    [attempt, retry] = useState(0);
  useEffect(() => {
    if (!query?.code) return;
    let alive = true;
    async function refresh() {
      try {
        const found = query.last4
          ? await trackBookingByLab(lab?.slug, query.code, query.last4)
          : await track(query.code, lab?.id);
        if (alive) {
          setRows(found);
          setError("");
        }
      } catch (e) {
        if (alive) setError(e.message);
      }
    }
    refresh();
    const timer = setInterval(refresh, 10000);
    window.addEventListener("storage", refresh);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("storage", refresh);
    };
  }, [query, attempt, lab?.slug, lab?.id]);
  const go = (code, last4 = "") => {
    const cleanCode = code.trim().toUpperCase();
    const cleanLast4 = last4.trim();
    setRows(null);
    setError("");
    setCodeInput(cleanCode);
    setLast4Input(cleanLast4);
    search({ code: cleanCode, last4: cleanLast4 });
    retry((x) => x + 1);
  };
  const demoHints =
    lab?.slug === "citycare-demo"
      ? [
          ["CC-DEMO-201", "1122"],
          ["CC-DEMO-202", "2233"],
        ]
      : [
          ["TV-DEMO-101", "3210"],
          ["TV-DEMO-102", "4321"],
        ];
  return (
    <Modal title="Track Sample" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(codeInput, last4Input);
        }}
        className="stack"
      >
        <div className="pair">
          <label>
            Booking code
            <input
              required
              aria-label="Booking code"
              placeholder="e.g. TV-DEMO-101"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
            />
          </label>
          <label>
            Last 4 digits of mobile
            <input
              required={!/^\d{10}$/.test(codeInput.trim())}
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              aria-label="Last 4 digits of mobile"
              placeholder="e.g. 3210"
              value={last4Input}
              onChange={(e) =>
                setLast4Input(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
            />
          </label>
        </div>
        <button className="primary">
          <Search />
          Track Sample
        </button>
      </form>
      {local && (
        <div className="hint">
          <small>
            Local demo ({lab?.lab_name || "TruVitals"}) · Try this lab’s sample
            bookings
          </small>
          <div className="between flex-wrap">
            {demoHints.map(([id, last4]) => (
              <button
                type="button"
                className="textbtn"
                key={id}
                onClick={() => go(id, last4)}
              >
                {id} · {last4}
              </button>
            ))}
          </div>
        </div>
      )}
      {error ? (
        <p role="alert">{error}</p>
      ) : query && !rows ? (
        <Spin />
      ) : rows?.length === 0 ? (
        <p>No matching booking found for {lab?.lab_name || "this lab"}.</p>
      ) : (
        rows?.map((b) => (
          <Progress
            key={b.id + b.status}
            b={b}
            phoneLast4={query?.last4}
            refresh={() => go(query.code, query.last4)}
          />
        ))
      )}
    </Modal>
  );
}
export function Chat({ track }) {
  const { active, lab } = useLab();
  const deskTitle = (lab?.lab_name || "TruVitals") + " Help Desk";
  const [open, show] = useState(false),
    [messages, set] = useState([]),
    [text, type] = useState(""),
    [busy, wait] = useState(false);
  const list = useRef();
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages, open, busy]);
  async function ask(q) {
    if (!q.trim() || busy) return;
    type("");
    wait(true);
    set((prev) => [...prev, { q }]);
    let result;
    if (!blocked(q))
      try {
        result = await ai("lab_assistant", q, {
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
      } catch {
        /* offline rules */
      }
    set((prev) => [
      ...prev,
      {
        reply: reception(q, active, result, lab),
        label: result
          ? "Gemini AI"
          : blocked(q)
            ? "Lab rules"
            : "Local fallback",
      },
    ]);
    wait(false);
  }
  return (
    <aside className="chat">
      {open ? (
        <section className="chatbox">
          <div className="between">
            <h3 className="row">
              <Headset />
              {deskTitle}
            </h3>
            <button
              className="icon"
              aria-label="Close chat"
              onClick={() => show(false)}
            >
              <X />
            </button>
          </div>
          <div ref={list} className="messages stack" aria-live="polite">
            <p>
              Namaste! I’m here 24/7 for prices, test prep, collection and
              tracking.
            </p>
            {messages.map((m, i) => (
              <p key={i} className={m.q ? "question" : ""}>
                {m.q || m.reply}
                {m.label && <small>{m.label}</small>}
              </p>
            ))}
            {busy && <Spin />}
          </div>
          <div className="between">
            <button
              className="textbtn"
              onClick={() => ask("Home collection timings")}
            >
              Home collection
            </button>
            <button
              className="textbtn"
              onClick={() => {
                show(false);
                track();
              }}
            >
              Track Sample
            </button>
          </div>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              ask(text);
            }}
          >
            <input
              placeholder="Ask in English or Hinglish"
              aria-label="Question"
              value={text}
              onChange={(e) => type(e.target.value)}
              maxLength={250}
            />
            <button className="primary" disabled={busy} aria-label="Send">
              <Send />
            </button>
          </form>
        </section>
      ) : (
        <button
          className="chatbtn"
          aria-label={deskTitle}
          onClick={() => show(true)}
        >
          <MessagesSquare />
          <i />
        </button>
      )}
    </aside>
  );
}
