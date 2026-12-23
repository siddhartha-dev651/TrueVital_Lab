import { SlotPicker } from "./Scheduling";
import { createContext, useContext, useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { createPortal } from "react-dom";
import {
  X,
  LoaderCircle,
  Minus,
  Plus,
  MapPin,
  MessageCircle,
} from "lucide-react";
import {
  money,
  slots,
  summary,
  today,
  available,
  displayDate,
} from "./lib/model";
export const Context = createContext();
export const useLab = () => useContext(Context);
export function useTask() {
  const { notify } = useLab(),
    [busy, setBusy] = useState(false),
    lock = useRef(false);
  async function run(fn, msg) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await fn();
      if (msg) notify(msg);
    } catch (e) {
      notify(e.message || "Please try again");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return [run, busy];
}
export function Logo({ lab, to = "/" }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [lab?.logo_url]);
  const src = !broken && lab?.logo_url ? lab.logo_url : "/mark.svg";
  if (lab) {
    const words = String(lab.lab_name || "TruVitals").split(" ");
    const first = words[0];
    const rest = words.slice(1).join(" ");
    return (
      <Link className="brand" to={to} onClick={() => window.scrollTo(0, 0)}>
        <img
          width="44"
          height="44"
          src={src}
          alt=""
          onError={() => setBroken(true)}
          className="object-contain rounded-lg"
        />
        <span>
          {first}
          {rest && <span> {rest}</span>}
          <small>{lab.city ? lab.city : "Diagnostics"}</small>
        </span>
      </Link>
    );
  }
  return (
    <Link className="brand" to={to} onClick={() => window.scrollTo(0, 0)}>
      <img width="44" height="44" src="/mark.svg" alt="" />
      <span>
        Tru<span>Vitals</span>
        <small>Diagnostics</small>
      </span>
    </Link>
  );
}
export const Spin = () => <LoaderCircle className="animate-spin" />;
export function Modal({
  title,
  close,
  children,
  drawer = false,
  wide = false,
}) {
  const ref = useRef(),
    exit = useRef(close);
  exit.current = close;
  useEffect(() => {
    const original = document.body.style.overflow,
      last = document.activeElement;
    document.body.style.overflow = "hidden";
    ref.current.focus();
    const key = (e) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        exit.current();
      }
      if (e.key === "Tab") {
        const nodes = [
          ...ref.current.querySelectorAll(
            "button,input,textarea,select,a[href]",
          ),
        ].filter((el) => !el.disabled && el.offsetWidth);
        const dest = e.shiftKey ? nodes.at(-1) : nodes[0];
        if (
          document.activeElement === (e.shiftKey ? nodes[0] : nodes.at(-1)) ||
          document.activeElement === ref.current
        ) {
          e.preventDefault();
          dest?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = original;
      last?.focus();
      document.removeEventListener("keydown", key);
    };
  }, []);
  return createPortal(
    <div
      className={"overlay " + (drawer ? "drawer" : "")}
      onMouseDown={(e) => e.target === e.currentTarget && close()}
    >
      <section
        className={"modal " + (wide ? "wide" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
      >
        <div className="between modalhead">
          <h2>{title}</h2>
          <button aria-label="Close" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        <div className="stack pad">{children}</div>
      </section>
    </div>,
    document.body,
  );
}
export function WhatsApp({ phone, text, children }) {
  return (
    <a
      className="whatsapp-btn"
      target="_blank"
      rel="noopener noreferrer"
      href={"https://wa.me/91" + phone + "?text=" + encodeURIComponent(text)}
    >
      <MessageCircle />
      {children}
    </a>
  );
}
import { publicOrigin } from "./lib/env";
export { publicOrigin };
export const labBookingUrl = (labSlug) =>
  publicOrigin() + "/l/" + encodeURIComponent(labSlug);
export const trackingLink = (b, labSlug) => {
  if (labSlug) return labBookingUrl(labSlug) + "#track";
  const code = b.booking_code || b.id;
  return publicOrigin() + "/?track=" + encodeURIComponent(code);
};
export function Stepper({ value, set, min = 0, max = Infinity, label }) {
  return (
    <div className="stepper">
      <button
        type="button"
        disabled={value <= min}
        aria-label={"Decrease " + label}
        onClick={() => set(value - 1)}
      >
        <Minus />
      </button>
      <b>{value}</b>
      <button
        type="button"
        aria-label={"Increase " + label}
        disabled={value >= max}
        onClick={() => set(value + 1)}
      >
        <Plus />
      </button>
    </div>
  );
}
export function Price({ items, members, mode, lab: propLab }) {
  const ctx = useLab();
  const lab = propLab || ctx?.lab;
  const { subtotal, discount, percent, fee, total } = summary(
    items,
    members,
    mode,
    lab,
  );
  return (
    <div className="price stack">
      <div className="between">
        <span>
          Tests × {members} {members === 1 ? "member" : "members"}
        </span>
        {money(subtotal)}
      </div>
      {!!discount && (
        <div className="between kesariya">
          <span>Family discount ({percent}%)</span>−{money(discount)}
        </div>
      )}
      {mode === "Home" && (
        <div className="between">
          <span>Home collection</span>
          {fee ? money(fee) : "Free"}
        </div>
      )}
      <h3 className="between">
        <span>Total</span>
        {money(total)}
      </h3>
    </div>
  );
}
export function Switch({ options, value, set }) {
  return (
    <div className="switch">
      {Object.entries(options).map(([key, label]) => (
        <button
          type="button"
          onClick={() => set(key)}
          aria-pressed={key === value}
          key={key}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
export const emptyForm = () => ({
  name: "",
  phone: "",
  age: "",
  gender: "",
  mode: "Home",
  members: 1,
  address: "",
  pin: "",
  date: today(available(today(), slots.at(-1)) ? 0 : 1),
  slot: "",
  payment: "UPI",
  location: "",
});
export function Patient({ value, set, short = false }) {
  const [run, busy] = useTask();
  const field = (key) => ({
    value: value[key],
    required: true,
    onChange: (e) =>
      set({
        ...value,
        [key]: e.target.value,
        ...(key === "date" ? { slot: "" } : {}),
      }),
  });
  const gps = () =>
    run(async () => {
      if (!navigator.geolocation)
        throw Error(
          "GPS requires HTTPS or localhost. Enter your address manually.",
        );
      const pos = await new Promise((res, rej) =>
        navigator.geolocation.getCurrentPosition(res, rej, {
          timeout: 10000,
          enableHighAccuracy: true,
        }),
      );
      set((prev) => ({
        ...prev,
        location:
          "https://www.google.com/maps?q=" +
          pos.coords.latitude +
          "," +
          pos.coords.longitude,
      }));
    }, "Google Maps location saved");
  return (
    <>
      <label>
        Patient name
        <input
          {...field("name")}
          minLength="2"
          maxLength="100"
          autoComplete="name"
          placeholder="Full name"
        />
      </label>
      <label>
        Mobile number
        <input
          {...field("phone")}
          type="tel"
          inputMode="numeric"
          pattern="[6-9][0-9]{9}"
          maxLength="10"
          placeholder="10-digit mobile number"
          autoComplete="tel-national"
        />
      </label>
      {short ? (
        <Collection value={value} set={set} />
      ) : (
        <>
          <div className="pair">
            <label>
              Age
              <input {...field("age")} type="number" min="0" max="120" />
            </label>
            <label>
              Gender
              <select {...field("gender")}>
                <option value="">Select</option>
                <option>Female</option>
                <option>Male</option>
                <option>Other</option>
              </select>
            </label>
          </div>
          {value.mode === "Home" && (
            <>
              <label>
                Full address
                <textarea
                  {...field("address")}
                  minLength="5"
                  maxLength="500"
                  autoComplete="street-address"
                  placeholder="House, street, landmark, city & PIN"
                />
              </label>
              <button
                type="button"
                className="textbtn"
                disabled={busy}
                onClick={gps}
              >
                {busy ? <Spin /> : <MapPin />}
                {value.location
                  ? "Location saved · Update GPS"
                  : "Use Current GPS Location"}
              </button>
            </>
          )}
          <SlotPicker value={value} set={set} />
          <b>Payment mode</b>
          <Switch
            options={{
              UPI: "UPI",
              Cash:
                value.mode === "Home" ? "Cash at Collection" : "Cash at Lab",
            }}
            value={value.payment}
            set={(payment) => set({ ...value, payment })}
          />
        </>
      )}
    </>
  );
}
export function Collection({ value, set }) {
  return (
    <Switch
      options={{ Home: "Home Sample Collection", Lab: "Lab Visit" }}
      value={value.mode}
      set={(mode) => set({ ...value, mode })}
    />
  );
}
export const schedule = (b) =>
  b.date
    ? displayDate(b.date) + " · " + b.slot + " IST"
    : "We’ll call to confirm a slot.";
export function TestPicker({ ids, set }) {
  const { active } = useLab();
  return (
    <div className="picker">
      {active.map((t) => (
        <label key={t.id}>
          <input
            type="checkbox"
            checked={ids.includes(t.id)}
            onChange={(e) =>
              set(
                e.target.checked
                  ? [...ids, t.id]
                  : ids.filter((id) => id !== t.id),
              )
            }
          />
          {t.name} <b className="ml-auto">{money(t.price)}</b>
        </label>
      ))}
    </div>
  );
}
