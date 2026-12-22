import { useEffect, useState } from "react";
import { CalendarClock, Download, ShieldCheck } from "lucide-react";
import { slots, available, today } from "./lib/model";
import {
  save,
  local,
  availability,
  sendOTP,
  moveBooking,
  downloadReport,
} from "./lib/dataService";
import { useLab, useTask } from "./ui";
import { canMove } from "./lib/operations";

export function SlotPicker({ value, set, compact = false, original }) {
  const { settings, lab } = useLab();
  const { pin = "", mode, date, slot } = value;
  const home = mode === "Home";
  const [state, update] = useState({});
  const key = (lab?.id || "") + "-" + pin + "-" + date;
  useEffect(() => {
    if (!home || pin.length !== 6 || !date) return;
    let live = true;
    const load = () =>
      availability(pin, date, lab?.id)
        .then((counts) => {
          if (live) update({ key, counts });
        })
        .catch((e) => {
          if (live) update({ key, error: e.message });
        });
    load();
    const timer = setInterval(load, 20000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [pin, date, home, settings.zones, lab?.id]);
  const counts = state.key === key ? state.counts : null;
  const disabled = (s, i) =>
    !available(date, s) ||
    (home && !counts?.[i]) ||
    (original?.date === date && original?.slot === s);
  return (
    <>
      {home && (
        <label>
          Collection PIN code
          <input
            inputMode="numeric"
            required
            pattern="[1-9][0-9]{5}"
            maxLength={6}
            placeholder="6-digit PIN"
            value={pin || ""}
            readOnly={!!original?.pin}
            onChange={(e) =>
              set({
                ...value,
                pin: e.target.value.replace(/\D/g, ""),
                slot: "",
              })
            }
          />
          {local && (
            <small>
              Demo areas · {Object.keys(settings.zones || {}).join(", ")}
            </small>
          )}
          {state.key === key && state.error && (
            <small className="red">{state.error}</small>
          )}
        </label>
      )}
      <label>
        Collection date (IST)
        <input
          required
          type="date"
          min={today()}
          value={date}
          onChange={(e) => set({ ...value, date: e.target.value, slot: "" })}
        />
      </label>
      {compact ? (
        <label>
          Slot (IST)
          <select
            value={slot}
            required
            onChange={(e) => set({ ...value, slot: e.target.value })}
          >
            <option value="">Choose time</option>
            {slots.map((s, i) => (
              <option key={s} disabled={disabled(s, i)}>
                {s}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <div className="pair">
          {slots.map((s, i) => (
            <button
              type="button"
              aria-label={s}
              disabled={disabled(s, i)}
              key={s}
              className={slot === s ? "primary" : "outline"}
              onClick={() => set({ ...value, slot: s })}
            >
              <span>
                {s}
                {home && counts && available(date, s) && (
                  <span className="block text-xs">
                    {counts[i] ? counts[i] + " left" : "Full"}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
      {!slots.some((s, i) => !disabled(s, i)) && (!home || counts) && (
        <p>Choose a later date for more slots.</p>
      )}
    </>
  );
}

export function Access({ b, refresh }) {
  const ready = b.status === "report_ready";
  const [open, show] = useState(false),
    [code, setCode] = useState(""),
    [challenge, setChallenge] = useState(null),
    [full, setFull] = useState(""),
    [member, select] = useState(0);
  const [form, set] = useState({
    date: today(1),
    slot: "",
    mode: b.mode,
    pin: b.pin || "",
  });
  const [run, busy] = useTask(),
    { notify, lab } = useLab();
  if (!ready && !canMove(b)) return null;
  const id = b.masked ? full.trim().toUpperCase() : b.id;
  if (!ready && !open)
    return (
      <button className="outline" onClick={() => show(true)}>
        <CalendarClock />
        Reschedule booking
      </button>
    );
  const requestCode = () =>
    run(async () => {
      if (!id || (b.masked && !id.endsWith(b.id.slice(-4))))
        throw Error("Check the full booking ID.");
      setCode("");
      setChallenge(await sendOTP(id, lab?.id));
    });
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!challenge) return requestCode();
        run(async () => {
          if (ready) {
            await downloadReport(id, code, member, lab?.id);
            notify("PDF download started");
          } else {
            await moveBooking(id, code, form, lab?.id);
            show(false);
            refresh();
            notify("Booking rescheduled");
          }
          setChallenge(null);
          setCode("");
        });
      }}
    >
      {b.masked && (
        <label>
          Full booking ID
          <input
            required
            value={full}
            onChange={(e) => {
              setFull(e.target.value);
              setChallenge(null);
            }}
          />
        </label>
      )}
      {!ready && (
        <>
          <h3>New appointment</h3>
          <SlotPicker value={form} set={set} original={b} />
        </>
      )}
      {ready && b.count > 1 && (
        <label>
          Report for
          <select
            value={member}
            onChange={(e) => select(Number(e.target.value))}
          >
            {Array.from({ length: b.count }, (_, i) => (
              <option value={i} key={i}>
                Member {i + 1} · Booking order
              </option>
            ))}
          </select>
        </label>
      )}
      {!challenge ? (
        <button className="primary" disabled={busy || (!ready && !form.slot)}>
          <ShieldCheck />
          Send OTP
        </button>
      ) : (
        <>
          {local ? (
            <p className="hint">
              Demo OTP · <b data-testid="otp">{challenge.code}</b> · Valid for 5
              min
            </p>
          ) : (
            <p>Enter the code sent to your registered mobile.</p>
          )}
          <label>
            6-digit OTP
            <input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button
            className="textbtn"
            type="button"
            disabled={busy}
            onClick={requestCode}
          >
            Resend OTP
          </button>
          <button className="primary" disabled={busy || (!ready && !form.slot)}>
            {ready ? (
              <>
                <Download />
                Download Report PDF
              </>
            ) : (
              "Confirm reschedule"
            )}
          </button>
        </>
      )}
    </form>
  );
}

export function Zones() {
  const { settings, lab, refresh } = useLab(),
    [run, busy] = useTask();
  const [pin, choose] = useState(""),
    [limits, set] = useState([1, 1, 1, 1]);
  const zones = settings.zones || {};
  function saveAreas(next) {
    run(async () => {
      await save("settings", { id: 1, zones: next }, false, lab?.id);
      await refresh();
      choose("");
      set([1, 1, 1, 1]);
    }, "Service areas updated");
  }
  return (
    <section className="card stack">
      <h2>Service areas</h2>
      <p>Set the maximum home visits per slot, per day. Zero closes a slot.</p>
      {Object.entries(zones).map(([area, counts]) => (
        <div className="between flex-wrap" key={area}>
          <b>{area}</b>
          <span>{counts.join(" / ")}</span>
          <button
            className="textbtn"
            onClick={() => {
              choose(area);
              set(counts);
            }}
          >
            Edit
          </button>
          <button
            className="textbtn red"
            onClick={() =>
              saveAreas(
                Object.fromEntries(
                  Object.entries(zones).filter(([key]) => key !== area),
                ),
              )
            }
          >
            Remove
          </button>
        </div>
      ))}
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          saveAreas({ ...zones, [pin]: limits.map(Number) });
        }}
      >
        <label>
          Service PIN
          <input
            required
            pattern="[1-9][0-9]{5}"
            maxLength={6}
            value={pin}
            onChange={(e) => {
              choose(e.target.value);
              if (zones[e.target.value]) set(zones[e.target.value]);
            }}
          />
        </label>
        <div className="pair">
          {slots.map((slot, i) => (
            <label key={slot}>
              {slot}
              <input
                required
                type="number"
                min="0"
                max="500"
                value={limits[i]}
                onChange={(e) =>
                  set(limits.map((n, j) => (i === j ? e.target.value : n)))
                }
              />
            </label>
          ))}
        </div>
        <button className="primary" disabled={busy}>
          Save slot limits
        </button>
      </form>
    </section>
  );
}
