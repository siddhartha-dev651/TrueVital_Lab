import { Zones } from "./Scheduling";
import { Batches } from "./StaffTools";
import TelegramAlerts from "./TelegramAlerts";
import { usableStock } from "./lib/operations";
import { useState } from "react";
import { Download, Plus, Pencil, Upload, X } from "lucide-react";
import { useLab, useTask, Stepper, Modal } from "./ui";
import { money, uid, categories } from "./lib/model";
import {
  save,
  changeStock,
  compressLogo,
  download,
  local,
} from "./lib/dataService";

export function Doctors() {
  const { doctors, bookings, lab, refresh } = useLab(),
    [name, set] = useState(""),
    [run, busy] = useTask();
  const rows = doctors.map((d) => {
    const referred = bookings.filter((b) => b.doctor_id === d.id);
    return [
      d.name,
      referred.reduce((sum, b) => sum + b.members, 0),
      referred.reduce((sum, b) => sum + b.total, 0),
    ];
  });
  function csv() {
    const escape = (value) =>
      '"' +
      String(value)
        .replace(/^([\s]*[=+@-])/, "'$1")
        .replaceAll('"', '""') +
      '"';
    const content = [["Referring doctor", "Patients", "Billing INR"], ...rows]
      .map((r) => r.map(escape).join(","))
      .join("\r\n");
    download(
      new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8" }),
      (lab?.slug || "TruVitals") + "-referrals.csv",
    );
  }
  return (
    <section className="card stack">
      <div className="between flex-wrap">
        <h2>Doctor Referral Ledger</h2>
        <button className="outline" onClick={csv}>
          <Download />
          Export CSV
        </button>
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            if (
              !name.trim() ||
              doctors.some(
                (d) => d.name.toLowerCase() === name.trim().toLowerCase(),
              )
            )
              throw Error("Enter a new doctor or clinic name.");
            await save(
              "doctors",
              { id: uid(), name: name.trim() },
              true,
              lab?.id,
            );
            set("");
            await refresh();
          }, "Added to ledger");
        }}
      >
        <input
          placeholder="Doctor or clinic name"
          aria-label="Doctor or clinic name"
          required
          value={name}
          maxLength={120}
          onChange={(e) => set(e.target.value)}
        />
        <button disabled={busy} className="primary">
          <Plus />
          Add
        </button>
      </form>
      <table>
        <thead>
          <tr>
            <th>Doctor / Clinic</th>
            <th>Patients</th>
            <th>Billing</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, count, total]) => (
            <tr key={name}>
              <td>{name}</td>
              <td>{count}</td>
              <td>{money(total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
export function Inventory() {
  const { inventory, lab, refresh } = useLab(),
    [run] = useTask();
  return (
    <div className="gridcards">
      {inventory.map((i) => (
        <div className="card stack" key={i.id}>
          <h3>{i.name}</h3>
          <div className="between">
            <div>
              <p>
                Usable {usableStock(i)} · Minimum {i.min_threshold}
              </p>
              <small>Loose stock</small>
              {usableStock(i) <= i.min_threshold && (
                <b className="red">Low Stock</b>
              )}
            </div>
            <Stepper
              label={i.name}
              value={i.current_stock}
              set={(n) =>
                run(async () => {
                  await changeStock(i.id, n - i.current_stock, lab?.id);
                  await refresh();
                })
              }
            />
          </div>
          <Batches kit={i} />
        </div>
      ))}
    </div>
  );
}
export function Settings() {
  const { settings, lab, notify, refresh } = useLab(),
    [run, busy] = useTask();
  const [labName, setLabName] = useState(lab?.lab_name || ""),
    [tagline, setTagline] = useState(lab?.tagline || ""),
    [upi, set] = useState(lab?.upi_id || settings.upi || ""),
    [labPhone, setLabPhone] = useState(lab?.phone || settings.phone || ""),
    [whatsapp, setWhatsapp] = useState(
      lab?.whatsapp_number || settings.phone || "",
    ),
    [address, setAddress] = useState(lab?.address || ""),
    [city, setCity] = useState(lab?.city || ""),
    [logoUrl, setLogoUrl] = useState(lab?.logo_url || ""),
    [freeAbove, setFreeAbove] = useState(lab?.home_fee_free_above ?? 500),
    [feeAmount, setFeeAmount] = useState(lab?.home_fee_amount ?? 100);

  async function onLogoUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await compressLogo(file);
      setLogoUrl(dataUrl);
      notify("Logo ready — click Save Settings to apply");
    } catch (err) {
      notify(err.message || "Could not process logo");
    }
  }

  return (
    <div className="grid gap-5 md:grid-cols-2 items-start">
      <form
        className="card stack max-w-xl"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await save(
              "settings",
              {
                id: 1,
                lab_name: labName.trim(),
                tagline: tagline.trim(),
                upi,
                phone: labPhone,
                whatsapp_number: whatsapp,
                address: address.trim(),
                city: city.trim(),
                logo_url: logoUrl.trim() || null,
                home_fee_free_above: Number(freeAbove),
                home_fee_amount: Number(feeAmount),
              },
              false,
              lab?.id,
            );
            await refresh();
          }, "Lab settings saved");
        }}
      >
        <h2>Lab Profile &amp; Settings</h2>
        <p>
          Verify the payee in a UPI app and your phone/WhatsApp numbers before
          accepting bookings.{" "}
          {local ? "Local changes apply to this browser." : ""}
        </p>
        <div className="pair">
          <label>
            Lab Name
            <input
              value={labName}
              required
              maxLength={120}
              onChange={(e) => setLabName(e.target.value)}
            />
          </label>
          <label>
            City
            <input
              value={city}
              maxLength={80}
              onChange={(e) => setCity(e.target.value)}
            />
          </label>
        </div>
        <label>
          Tagline
          <input
            value={tagline}
            maxLength={160}
            onChange={(e) => setTagline(e.target.value)}
          />
        </label>
        <label>
          Address
          <input
            value={address}
            maxLength={250}
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>
        <div className="pair">
          <label>
            Lab Phone (+91)
            <input
              value={labPhone}
              required
              type="tel"
              maxLength={10}
              pattern="[6-9][0-9]{9}"
              onChange={(e) => setLabPhone(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          <label>
            WhatsApp number (+91)
            <input
              value={whatsapp}
              required
              type="tel"
              maxLength={10}
              pattern="[6-9][0-9]{9}"
              onChange={(e) => setWhatsapp(e.target.value.replace(/\D/g, ""))}
            />
          </label>
        </div>
        <label>
          Lab UPI ID
          <input
            value={upi}
            required
            maxLength={100}
            pattern="[a-zA-Z0-9._\-]+@[a-zA-Z0-9.\-]+"
            title="Enter a UPI ID like lab@bank"
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          Lab Logo (URL or upload)
          <div className="row flex-wrap">
            {logoUrl && (
              <img
                src={logoUrl}
                alt="Current lab logo"
                className="logoPreview"
              />
            )}
            <input
              value={logoUrl.startsWith("data:") ? "" : logoUrl}
              placeholder="https://... or upload"
              onChange={(e) => setLogoUrl(e.target.value)}
              style={{ flex: 1, minWidth: 160 }}
            />
            <label className="outline shrink-0">
              <Upload />
              Upload
              <input
                className="sr-only"
                type="file"
                accept="image/*"
                onChange={onLogoUpload}
              />
            </label>
            {logoUrl && (
              <button
                type="button"
                className="icon"
                aria-label="Clear logo"
                onClick={() => setLogoUrl("")}
              >
                <X />
              </button>
            )}
          </div>
        </label>
        <div className="pair">
          <label>
            Free Home Visit Above (₹)
            <input
              type="number"
              min={0}
              value={freeAbove}
              onChange={(e) => setFreeAbove(e.target.value)}
            />
          </label>
          <label>
            Home Collection Fee (₹)
            <input
              type="number"
              min={0}
              value={feeAmount}
              onChange={(e) => setFeeAmount(e.target.value)}
            />
          </label>
        </div>
        <button className="primary" disabled={busy}>
          Save Settings
        </button>
      </form>
      <div className="stack">
        <Zones />
        <TelegramAlerts />
      </div>
    </div>
  );
}
export function Catalog() {
  const { tests, lab, refresh } = useLab(),
    [edit, select] = useState(null),
    [run, busy] = useTask(),
    [query, set] = useState("");
  return (
    <div className="stack">
      <div className="between">
        <input
          type="search"
          aria-label="Search catalog"
          placeholder="Search catalog"
          value={query}
          onChange={(e) => set(e.target.value)}
        />
        <button className="primary shrink-0" onClick={() => select({})}>
          <Plus />
          Add test
        </button>
      </div>
      {tests
        .filter((t) =>
          t.name.toLowerCase().includes(query.trim().toLowerCase()),
        )
        .map((t) => (
          <div className="card between flex-wrap" key={t.id}>
            <div>
              <h3>{t.name}</h3>
              <p>
                {money(t.price)} · {t.sample} · {t.tat}
              </p>
            </div>
            <div className="row">
              <button className="outline" onClick={() => select(t)}>
                <Pencil />
                Edit
              </button>
              <button
                disabled={busy}
                className={t.active ? "primary" : "outline"}
                aria-pressed={t.active}
                onClick={() =>
                  run(async () => {
                    await save(
                      "tests",
                      { id: t.id, active: !t.active },
                      false,
                      lab?.id,
                    );
                    await refresh();
                  }, "Catalog updated")
                }
              >
                {t.active ? "Active" : "Hidden"}
              </button>
            </div>
          </div>
        ))}
      {edit && <Editor item={edit} close={() => select(null)} />}
    </div>
  );
}
function Editor({ item, close }) {
  const { tests, lab, refresh } = useLab(),
    [run, busy] = useTask();
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    run(async () => {
      for (const k in data) data[k] = data[k].trim();
      if (!data.name || !data.sample || !data.prep || !data.tat)
        throw Error("Fill in the required fields.");
      data.price = Number(data.price);
      data.popular = !!data.popular || data.category === "Popular";
      if (item.mrp) {
        data.mrp = Number(data.mrp);
        data.included = data.included
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        data.parameters = Number(data.parameters) || null;
        if (!data.included.length || data.price > data.mrp)
          throw Error("Check included tests and MRP.");
      }
      await save(
        "tests",
        {
          id: item.id || uid(),
          ...(!item.id
            ? { position: tests.length, active: true, included: [] }
            : {}),
          ...data,
        },
        !item.id,
        lab?.id,
      );
      await refresh();
      close();
    }, "Catalog saved");
  }
  return (
    <Modal title={item.id ? "Edit catalog item" : "Add test"} close={close}>
      <form className="stack" onSubmit={submit}>
        <label>
          Name
          <input
            name="name"
            defaultValue={item.name}
            maxLength={120}
            required
          />
        </label>
        <div className="pair">
          <label>
            Price (₹)
            <input
              name="price"
              type="number"
              min={1}
              max={1000000}
              defaultValue={item.price}
              required
            />
          </label>
          <label>
            Category
            <select name="category" defaultValue={item.category}>
              {categories.slice(1).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="pair">
          <label>
            Sample
            <input required name="sample" defaultValue={item.sample} />
          </label>
          <label>
            Turnaround
            <input required name="tat" defaultValue={item.tat} />
          </label>
        </div>
        <label>
          Preparation
          <input required name="prep" defaultValue={item.prep} />
        </label>
        <label>
          Search terms
          <input name="keywords" defaultValue={item.keywords} />
        </label>
        <label className="row">
          <input type="checkbox" name="popular" defaultChecked={item.popular} />
          Popular
        </label>
        {!!item.mrp && (
          <>
            <div className="pair">
              <label>
                MRP
                <input
                  name="mrp"
                  type="number"
                  min={1}
                  required
                  defaultValue={item.mrp}
                />
              </label>
              <label>
                Parameters
                <input
                  name="parameters"
                  type="number"
                  min={1}
                  defaultValue={item.parameters}
                />
              </label>
            </div>
            <label>
              Included tests (one per line)
              <textarea
                rows={5}
                required
                name="included"
                defaultValue={item.included.join("\n")}
              />
            </label>
          </>
        )}
        <button className="primary" disabled={busy}>
          Save
        </button>
      </form>
    </Modal>
  );
}
