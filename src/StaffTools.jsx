import { useState, useEffect, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useLab, useTask, Modal, Stepper } from "./ui";
import { save, local } from "./lib/dataService";
import { profileList, labelCode } from "./lib/operations";
import { today, displayDate } from "./lib/model";
export function Batches({ kit }) {
  const { lab, refresh } = useLab(),
    [run, busy] = useTask();
  const batches = kit.batches || [];
  const update = async (next) => {
    await save(
      "inventory",
      {
        id: kit.id,
        batches: next,
        revision: (kit.revision || 0) + 1,
      },
      false,
      lab?.id,
    );
    await refresh();
  };
  return (
    <>
      {batches.map((batch) => (
        <div key={batch.lot} className="between flex-wrap">
          <div>
            <b>{batch.lot}</b>
            <p>{displayDate(batch.expiry)}</p>
            {batch.expiry <= today(30) && (
              <strong className="red">
                {batch.expiry < today() ? "Expired" : "Expires within 30 days"}
              </strong>
            )}
          </div>
          <Stepper
            label={batch.lot}
            value={batch.qty}
            set={(qty) =>
              run(() =>
                update(
                  batches.map((b) => (b.lot === batch.lot ? { ...b, qty } : b)),
                ),
              )
            }
          />
        </div>
      ))}
      <details>
        <summary className="kesariya cursor-pointer">Add batch</summary>
        <form
          className="stack mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const { lot, expiry, qty } = Object.fromEntries(new FormData(form));
            run(async () => {
              if (!lot.trim() || batches.some((b) => b.lot === lot.trim()))
                throw Error("Use a unique batch number.");
              await update([
                ...batches,
                { lot: lot.trim(), expiry, qty: Number(qty) },
              ]);
              form.reset();
            }, "Batch added");
          }}
        >
          <label>
            Batch number
            <input required name="lot" maxLength={60} />
          </label>
          <label>
            Expiry
            <input required type="date" name="expiry" />
          </label>
          <label>
            Quantity
            <input required type="number" min={1} name="qty" />
          </label>
          <button disabled={busy} className="outline">
            Add stock
          </button>
        </form>
      </details>
    </>
  );
}
export function Audit() {
  const { audit } = useLab(),
    [query, set] = useState("");
  const rows = audit
    .filter((r) =>
      [r.actor, r.target, r.detail, r.entity]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (
    <section className="card stack">
      <h2>Audit log</h2>
      <input
        placeholder="Filter by staff, booking, action or item"
        value={query}
        onChange={(e) => set(e.target.value)}
      />
      {rows.length === 0 && <p>No matching events.</p>}
      {rows.map((r) => (
        <div key={r.id} className="border-b border-orange-100 pb-3 break-words">
          <div className="between flex-wrap">
            <b>
              {r.actor} · {r.entity}
            </b>
            <small>
              {new Date(r.created_at).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}{" "}
              IST
            </small>
          </div>
          <p>
            {r.target} · {r.detail}
          </p>
        </div>
      ))}
    </section>
  );
}
export function Labels({ b, close }) {
  return (
    <Modal title="Sample labels" close={close}>
      <div className="bill stack">
        {profileList(b).map((p, i) => (
          <div className="row border-b border-dashed py-3" key={i}>
            <QRCodeSVG size={104} marginSize={4} value={labelCode(b, i)} />
            <div>
              <b>
                {p.name} · {i + 1}
              </b>
              <p>{p.items.map((t) => t.name).join(", ")}</p>
              <small>{labelCode(b, i)}</small>
            </div>
          </div>
        ))}
      </div>
      <button className="primary" onClick={() => window.print()}>
        Print labels
      </button>
    </Modal>
  );
}
function Camera({ onScan, stop }) {
  const video = useRef();
  const { notify } = useLab();
  useEffect(() => {
    let alive = true,
      stream,
      timer;
    async function start() {
      const { default: decode } = await import("jsqr");
      if (!alive) return;
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      if (!alive) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const v = video.current;
      v.srcObject = stream;
      await v.play();
      if (!alive) return;
      const c = document.createElement("canvas"),
        ctx = c.getContext("2d", { willReadFrequently: true });
      timer = setInterval(() => {
        if (!v.videoWidth) return;
        c.width = 640;
        c.height = (640 * v.videoHeight) / v.videoWidth;
        ctx.drawImage(v, 0, 0, c.width, c.height);
        const found = decode(
          ctx.getImageData(0, 0, c.width, c.height).data,
          c.width,
          c.height,
        );
        if (found) {
          clearInterval(timer);
          onScan(found.data);
        }
      }, 260);
    }
    start().catch(() => {
      if (alive) {
        notify("Camera unavailable. Enter the label code.");
        stop();
      }
    });
    return () => {
      alive = false;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <video ref={video} muted playsInline className="rounded-xl max-h-64" />
  );
}
export function Scanner() {
  const { bookings, lab, refresh } = useLab(),
    [code, set] = useState(""),
    [camera, show] = useState(false),
    [run, busy] = useTask();
  const b = bookings.find((b) =>
    profileList(b).some((_, i) => labelCode(b, i) === code),
  );
  const index = b
    ? profileList(b).findIndex((_, i) => labelCode(b, i) === code)
    : -1;
  const received = b?.received || [];
  return (
    <section className="card stack">
      <h2>Receive sample</h2>
      <div className="row">
        <input
          aria-label="Label code"
          placeholder="Scan or type label code"
          value={code}
          onChange={(e) => set(e.target.value.trim().toUpperCase())}
        />
        <button className="outline" onClick={() => show(!camera)}>
          {camera ? "Stop" : "Camera"}
        </button>
      </div>
      {camera && (
        <Camera
          stop={() => show(false)}
          onScan={(v) => {
            show(false);
            set(v);
          }}
        />
      )}
      {code &&
        (!b ? (
          <p>Label not found.</p>
        ) : (
          <>
            <b>
              {profileList(b)[index].name} · {b.id}
            </b>
            {received.includes(code) ? (
              <p>Already received</p>
            ) : !["sample_collected", "lab_testing"].includes(b.status) ? (
              <p>Mark the sample collected before receipt.</p>
            ) : (
              <button
                disabled={busy}
                className="primary"
                onClick={() =>
                  run(async () => {
                    const next = [...received, code];
                    await save(
                      "bookings",
                      {
                        id: b.id,
                        received: next,
                        ...(next.length === profileList(b).length
                          ? { status: "lab_testing" }
                          : {}),
                      },
                      false,
                      lab?.id,
                    );
                    await refresh();
                  }, "Sample received")
                }
              >
                Confirm sample receipt
              </button>
            )}
          </>
        ))}
    </section>
  );
}
