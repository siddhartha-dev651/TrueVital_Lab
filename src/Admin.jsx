import { Audit, Scanner, Labels } from "./StaffTools";
import QrStandee from "./QrStandee";
import TelegramAlerts from "./TelegramAlerts";
import { profileList, usableStock } from "./lib/operations";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  LogOut,
  ArrowLeft,
  Plus,
  Phone,
  MapPin,
  CalendarDays,
  Truck,
  FileCheck,
  IndianRupee,
  PackageOpen,
  ReceiptText,
  Upload,
  Image,
  Check,
  Search,
  ExternalLink,
  Copy,
  UserPlus,
  MessageCircle,
  MailCheck,
  X,
} from "lucide-react";
import {
  Context,
  useLab,
  useTask,
  Logo,
  Switch,
  WhatsApp,
  publicOrigin,
  labBookingUrl,
  trackingLink,
  schedule,
  Spin,
} from "./ui";
import {
  local,
  currentUser,
  login,
  register,
  logout,
  listMyLabs,
  createLab,
  joinLabByInvite,
  createStaffInvite,
  compressLogo,
  slugify,
  getSelectedLabId,
  setSelectedLabId,
  loadData,
  watch,
  uploadPDF,
  save,
} from "./lib/dataService";
import { today, money, stages } from "./lib/model";
import { Quick, Bill, Review } from "./StaffForms";
import { Doctors, Inventory, Catalog, Settings } from "./Manage";
import "./admin.css";

function Login({ onAuth, notify }) {
  const [mode, setMode] = useState("login");
  const [busy, setBusy] = useState(false);
  const [confirmationMsg, setConfirmationMsg] = useState("");

  async function quickLogin(email) {
    if (busy) return;
    setBusy(true);
    setConfirmationMsg("");
    try {
      await login(email, "admin123");
      await onAuth();
    } catch (err) {
      notify(err.message || "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setConfirmationMsg("");
    try {
      const data = new FormData(e.target);
      const email = String(data.get("email") || "").trim();
      const password = String(data.get("password") || "");
      if (mode === "register") {
        const res = await register(
          email,
          password,
          String(data.get("display_name") || "Lab Owner").trim(),
        );
        if (res?.needsConfirmation) {
          setConfirmationMsg(
            "Account created! Please check your email inbox (" +
              email +
              ") and click the confirmation link before signing in.",
          );
          setMode("login");
          notify("Check your email to confirm your account");
          return;
        }
        notify("Account created");
      } else {
        await login(email, password);
      }
      await onAuth();
    } catch (err) {
      notify(err.message || "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="center min-h-screen pad">
      <form className="card stack login" onSubmit={submit}>
        <Logo to="/" />
        <Switch
          options={{ login: "Sign in", register: "Sign Up" }}
          value={mode}
          set={(next) => {
            setMode(next);
            if (next === "register") setConfirmationMsg("");
          }}
        />
        <h2>
          {mode === "login"
            ? "Lab Owner & Staff Login"
            : "Create Owner / Staff Account"}
        </h2>
        {confirmationMsg && (
          <div className="hint stack" role="status">
            <b className="row kesariya">
              <MailCheck />
              Email confirmation required
            </b>
            <small>{confirmationMsg}</small>
          </div>
        )}
        {local && mode === "login" && (
          <div className="hint stack">
            <b>Local Demo Mode · One-click Owner Logins</b>
            <div className="demoLogins">
              <button
                type="button"
                className="outline"
                disabled={busy}
                onClick={() => quickLogin("admin@truvitals.in")}
              >
                <span>Owner A · TruVitals (Indore)</span>
                <small>truvitals-demo</small>
              </button>
              <button
                type="button"
                className="outline"
                disabled={busy}
                onClick={() => quickLogin("admin@citycare.in")}
              >
                <span>Owner B · CityCare (Pune)</span>
                <small>citycare-demo</small>
              </button>
            </div>
            <small>
              Password for all demo accounts: <b>admin123</b>. Staff logins:
              reception@truvitals.in, collector@truvitals.in,
              reception@citycare.in, collector@citycare.in.
            </small>
          </div>
        )}
        {mode === "register" && (
          <label>
            Your name
            <input
              required
              name="display_name"
              maxLength={80}
              placeholder="Dr. / Owner / Staff name"
            />
          </label>
        )}
        <label>
          Email
          <input required type="email" name="email" autoComplete="username" />
        </label>
        <label>
          Password
          <input
            required
            type="password"
            name="password"
            minLength={mode === "register" ? 6 : undefined}
            autoComplete={
              mode === "register" ? "new-password" : "current-password"
            }
          />
        </label>
        <button disabled={busy} className="primary">
          {busy ? (
            <Spin />
          ) : mode === "login" ? (
            "Sign in"
          ) : (
            "Create account"
          )}
        </button>
        <Link className="textbtn" to="/">
          <ArrowLeft />
          Back to landing page
        </Link>
      </form>
    </main>
  );
}

function Onboarding({ user, onDone, onSignOut, notify }) {
  const [mode, setMode] = useState("create");
  const [busy, setBusy] = useState(false);
  const [labName, setLabName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [upiId, setUpiId] = useState("");

  function handleNameChange(val) {
    setLabName(val);
    if (!slugEdited) setSlug(slugify(val));
  }

  async function handleLogoFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await compressLogo(file);
      setLogoUrl(dataUrl);
      notify("Logo uploaded");
    } catch (err) {
      notify(err.message || "Could not process logo");
    }
  }

  async function submitCreate(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await createLab({
        lab_name: labName,
        slug,
        phone,
        whatsapp_number: whatsapp || phone,
        city,
        address,
        upi_id: upiId,
        logo_url: logoUrl || null,
        display_name: user?.display_name || "Lab Owner",
      });
      notify("Lab created with 15 tests, 6 packages, and 8 kits");
      await onDone();
    } catch (err) {
      notify(err.message || "Could not create lab");
    } finally {
      setBusy(false);
    }
  }

  async function submitJoin(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const f = Object.fromEntries(new FormData(e.target));
      await joinLabByInvite(f.invite_code);
      notify("Joined lab workspace");
      await onDone();
    } catch (err) {
      notify(err.message || "Could not redeem invite");
    } finally {
      setBusy(false);
    }
  }

  const previewUrl = labBookingUrl(slug || "your-lab-slug");

  return (
    <main className="center min-h-screen pad">
      <div className="card stack login" style={{ width: "min(560px, 96%)" }}>
        <div className="between">
          <Logo to="/" />
          <button className="icon" onClick={onSignOut} aria-label="Sign out">
            <LogOut />
            Sign out
          </button>
        </div>
        <div>
          <h2>Welcome, {user?.display_name || user?.email}</h2>
          <p>Choose how you want to get started:</p>
        </div>
        <Switch
          options={{
            create: "Register New Path Lab",
            join: "Join Existing Lab as Staff / Collector",
          }}
          value={mode}
          set={setMode}
        />
        {mode === "create" ? (
          <form className="stack" onSubmit={submitCreate}>
            <div className="pair">
              <label>
                Lab name
                <input
                  required
                  value={labName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  maxLength={120}
                  placeholder="Apex Diagnostics"
                />
              </label>
              <label>
                URL slug
                <input
                  required
                  value={slug}
                  onChange={(e) => {
                    setSlugEdited(true);
                    setSlug(slugify(e.target.value));
                  }}
                  placeholder="apex-diagnostics"
                  pattern="[a-z0-9][a-z0-9\-]{1,62}[a-z0-9]"
                  title="Lowercase letters, numbers, and hyphens only"
                />
              </label>
            </div>
            <small className="kesariya">
              Public booking link preview: <b>{previewUrl}</b>
            </small>
            <div className="pair">
              <label>
                Phone (10-digit)
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                  pattern="[6-9][0-9]{9}"
                  maxLength={10}
                  placeholder="9876543210"
                />
              </label>
              <label>
                WhatsApp Number
                <input
                  value={whatsapp}
                  onChange={(e) =>
                    setWhatsapp(e.target.value.replace(/\D/g, ""))
                  }
                  pattern="[6-9][0-9]{9}"
                  maxLength={10}
                  placeholder={phone || "Same as phone"}
                />
              </label>
            </div>
            <div className="pair">
              <label>
                City
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  maxLength={80}
                  placeholder="Indore"
                />
              </label>
              <label>
                UPI ID
                <input
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  maxLength={100}
                  placeholder="apexlab@upi"
                />
              </label>
            </div>
            <label>
              Full Address
              <input
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                maxLength={250}
                placeholder="Shop/Floor, Street, Area, Landmark"
              />
            </label>
            <label>
              Logo URL (optional) or upload an image
              <div className="row flex-wrap">
                {logoUrl && (
                  <img
                    src={logoUrl}
                    alt="Lab logo preview"
                    className="logoPreview"
                  />
                )}
                <input
                  value={logoUrl.startsWith("data:") ? "" : logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://... or upload"
                  style={{ flex: 1, minWidth: 160 }}
                />
                <label className="outline shrink-0">
                  <Upload />
                  Upload
                  <input
                    className="sr-only"
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFile}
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
            <button disabled={busy} className="primary">
              {busy ? (
                <Spin />
              ) : (
                "Create Lab (Seeds 15 Tests, 6 Packages & 8 Kits)"
              )}
            </button>
          </form>
        ) : (
          <form className="stack" onSubmit={submitJoin}>
            <p>
              Enter the invite code shared by your lab owner to join safely as{" "}
              <b>Reception</b> or <b>Collector</b>.
            </p>
            <label>
              Invite code
              <input
                required
                name="invite_code"
                maxLength={24}
                placeholder="e.g. AB12CD34"
              />
            </label>
            <button disabled={busy} className="primary">
              {busy ? <Spin /> : "Join Lab"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

const pending = (b) =>
  b.mode === "Home" && ["confirmed", "collector_assigned"].includes(b.status);
const isToday = (d) =>
  d &&
  new Date(new Date(d).getTime() + 19800000).toISOString().slice(0, 10) ===
    today();

function computeStats(bookings = [], inventory = []) {
  return {
    todayBookings: bookings.filter((x) => isToday(x.created_at)).length,
    pendingHome: bookings.filter(pending).length,
    reportsReady: bookings.filter((x) => x.status === "report_ready").length,
    todayRevenue: bookings.reduce(
      (sum, x) => sum + (x.paid && isToday(x.paid_at) ? Number(x.total || 0) : 0),
      0,
    ),
    lowStock: inventory.filter((x) => usableStock(x) <= x.min_threshold).length,
  };
}

function Metrics() {
  const { bookings: b, inventory, cachedStats } = useLab();
  const s = cachedStats || computeStats(b, inventory);
  const metrics = [
    [CalendarDays, "Today's Bookings", s.todayBookings],
    [Truck, "Pending Home Collections", s.pendingHome],
    [FileCheck, "Reports Ready", s.reportsReady],
    [IndianRupee, "Today's Revenue", money(s.todayRevenue)],
    [PackageOpen, "Low Stock", s.lowStock],
  ];
  return (
    <div className="metrics">
      {metrics.map(([Icon, label, n], i) => (
        <div key={label} className="card">
          <Icon className={i === 4 && n ? "red" : "kesariya"} />
          <h2>{n}</h2>
          <p>{label}</p>
        </div>
      ))}
    </div>
  );
}

function updateText(b, lab) {
  const labName = lab?.lab_name || "TruVitals Diagnostics";
  const notes = {
    confirmed:
      "Booking pakki hai. " +
      b.items.map((t) => t.name + " — " + t.prep).join(", "),
    collector_assigned:
      (b.collector || "Collector") + " aapke sample ke liye assigned hain.",
    sample_collected: "Sample mil gaya hai.",
    lab_testing: "Lab testing jaari hai.",
    report_ready:
      "Aapki PDF ready hai. Download directly after OTP verification.",
  };
  return (
    "Namaste " +
    b.name +
    "! " +
    labName +
    " · " +
    (b.booking_code || b.id) +
    " · " +
    stages[b.status] +
    ". " +
    notes[b.status] +
    " Track: " +
    trackingLink(b, lab?.slug)
  );
}

const paidPatch = (payment) => ({
  payment: payment || "Cash",
  paid: !!payment,
  paid_at: payment ? new Date().toISOString() : null,
});

function Job({ b, collector, show }) {
  const { doctors, lab, refresh } = useLab(),
    [run, busy] = useTask();
  const patch = (changes) =>
    run(async () => {
      await save("bookings", { id: b.id, ...changes }, false, lab?.id);
      await refresh();
    }, "Booking updated");
  const [name, setName] = useState(b.collector || "");
  const [method, setMethod] = useState(b.payment);
  const map =
    b.location ||
    "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(b.address);
  const unpriced = !b.items.length;
  const rxPath = b.prescription_path || b.prescription;
  const hasReport = Boolean(b.report_pdf_path || b.report);
  const upload = (e, i) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file)
      run(async () => {
        await uploadPDF(b, file, i, lab?.id);
        await refresh();
      }, "PDF saved");
  };
  return (
    <article className="card stack job">
      <div className="between flex-wrap">
        <div>
          <small className="kesariya">{b.booking_code || b.id}</small>
          <h3>
            {b.name} {b.age != null && " · " + b.age + " " + b.gender}
          </h3>
        </div>
        <div>
          <b>{unpriced ? "Price pending" : money(b.total)}</b>
          <p>
            {b.paid ? "Paid" : "Pending"} · {b.payment}
          </p>
        </div>
      </div>
      <div>
        <b>
          {b.mode === "Home" ? "Home collection" : "Lab visit"} · {schedule(b)}
        </b>
        <p>
          {b.phone} {b.address && " · " + b.address} {b.pin}
        </p>
        <p>
          {b.items.map((t) => t.name).join(", ") ||
            "Prescription awaiting review"}{" "}
          · {b.members} member(s)
        </p>
      </div>
      {b.family?.map((p, i) => (
        <p key={i}>
          {i + 1}. {p.name} · {p.age} {p.gender} ·{" "}
          {p.items.map((t) => t.name).join(", ")}
        </p>
      ))}
      {!unpriced && (
        <div className="row flex-wrap">
          <button className="textbtn" onClick={() => show("labels")}>
            Sample labels
          </button>
          {!!b.received?.length && <small>{b.received.length} received</small>}
          {!collector &&
            profileList(b).map((p, i) => (
              <label className="outline" key={i}>
                <Upload />
                {b.reports?.[i] || (!i && hasReport) ? "Replace" : "Upload"}{" "}
                Report PDF {b.family?.length ? "· " + p.name : ""}
                <input
                  className="sr-only"
                  type="file"
                  accept="application/pdf"
                  disabled={busy}
                  onChange={(e) => upload(e, i)}
                />
              </label>
            ))}
        </div>
      )}
      {collector ? (
        <>
          <div className="between">
            <span className="badge">{stages[b.status]}</span>
            {b.collector || "Unassigned"}
          </div>
          <div className="pair">
            <a className="outline" href={"tel:+91" + b.phone}>
              <Phone />
              Call
            </a>
            {b.address || b.location ? (
              <a
                className="outline"
                href={map}
                target="_blank"
                rel="noreferrer"
              >
                <MapPin />
                Google Maps
              </a>
            ) : (
              <span>Call for address</span>
            )}
          </div>
          {unpriced ? (
            <p>Waiting for reception to confirm tests and price.</p>
          ) : (
            <>
              {!b.paid && (
                <Switch
                  options={{ Cash: "Cash", UPI: "UPI" }}
                  value={method}
                  set={setMethod}
                />
              )}
              <button
                disabled={busy}
                className="primary"
                onClick={() =>
                  patch({
                    status: "sample_collected",
                    ...(b.paid ? {} : paidPatch(method)),
                  })
                }
              >
                <Check />
                {b.paid
                  ? "Mark Sample Collected"
                  : "Mark Sample Collected & Payment Received"}
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <div className="fields">
            <label>
              Status
              <select
                disabled={busy}
                value={b.status}
                onChange={(e) => patch({ status: e.target.value })}
              >
                {Object.entries(stages).map(([k, v]) => (
                  <option
                    key={k}
                    value={k}
                    disabled={
                      (k === "report_ready" && !hasReport) ||
                      (unpriced &&
                        !["confirmed", "collector_assigned"].includes(k))
                    }
                  >
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Collector
              <div className="row">
                <input
                  placeholder="Collector email"
                  value={name}
                  maxLength={90}
                  onChange={(e) => setName(e.target.value)}
                />
                <button
                  className="icon"
                  title="Save collector"
                  aria-label="Save collector"
                  disabled={busy || name.trim() === (b.collector || "")}
                  onClick={() =>
                    patch({
                      collector: name.trim(),
                      ...(["confirmed", "collector_assigned"].includes(b.status)
                        ? {
                            status: name.trim()
                              ? "collector_assigned"
                              : "confirmed",
                          }
                        : {}),
                    })
                  }
                >
                  <Check />
                </button>
              </div>
            </label>
            <label>
              Referring doctor
              <select
                disabled={busy}
                value={b.doctor_id || ""}
                onChange={(e) =>
                  patch({ doctor_id: e.target.value || null })
                }
              >
                <option value="">No referral</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Payment
              <select
                disabled={busy || unpriced}
                value={b.paid ? b.payment : ""}
                onChange={(e) => patch(paidPatch(e.target.value))}
              >
                <option value="">Pending</option>
                <option value="UPI">Paid via UPI</option>
                <option value="Cash">Paid via Cash</option>
              </select>
            </label>
          </div>
          <div className="row flex-wrap">
            {rxPath && (
              <button className="primary" onClick={() => show("review")}>
                <Image />
                View Prescription
              </button>
            )}
            {!unpriced && (
              <button className="outline" onClick={() => show("bill")}>
                <ReceiptText />
                Generate Bill
              </button>
            )}
            <WhatsApp phone={b.phone} text={updateText(b, lab)}>
              Send WhatsApp Update
            </WhatsApp>
            {busy && <Spin />}
          </div>
        </>
      )}
    </article>
  );
}

function Bookings({ collector = false }) {
  const { bookings } = useLab(),
    [q, set] = useState(""),
    [status, filter] = useState(""),
    [modal, show] = useState(null);
  const rows = bookings.filter(
    (b) =>
      (!collector || pending(b)) &&
      (!status || b.status === status) &&
      [
        b.id,
        b.booking_code,
        b.name,
        b.phone,
        b.collector,
        b.address,
        ...b.items.map((t) => t.name),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const booking = bookings.find((b) => b.id === modal?.id);
  return (
    <div className="stack">
      <div className="row filters">
        <Search />
        <input
          type="search"
          placeholder="Search bookings, patients, tests or collectors"
          aria-label="Search bookings"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        {!collector && (
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All statuses</option>
            {Object.entries(stages).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className={collector ? "gridcards" : "stack"}>
        {rows.map((b) => (
          <Job
            key={b.id + "-" + b.collector}
            b={b}
            collector={collector}
            show={(type) => show({ type, id: b.id })}
          />
        ))}
      </div>
      {!rows.length && (
        <div className="center card">
          {collector
            ? "No matching home collections."
            : "No matching bookings."}
        </div>
      )}
      {booking &&
        (modal.type === "labels" ? (
          <Labels b={booking} close={() => show(null)} />
        ) : modal.type === "bill" ? (
          <Bill b={booking} close={() => show(null)} />
        ) : (
          <Review b={booking} close={() => show(null)} />
        ))}
    </div>
  );
}

function Team() {
  const { lab, members = [], invites = [], staff, refresh, notify } = useLab();
  const [run, busy] = useTask();
  const [name, setName] = useState("");
  const [role, setRole] = useState("collector");

  const inviteText = (inv) =>
    `Namaste ${inv.display_name}! You are invited to join ${lab.lab_name} as ${inv.role}.\n` +
    `1. Open ${publicOrigin()}/admin\n` +
    `2. Sign Up with your email\n` +
    `3. Select "Join Existing Lab as Staff / Collector"\n` +
    `4. Enter Invite Code: ${inv.invite_code}`;

  return (
    <div className="grid gap-5 md:grid-cols-2 items-start">
      <section className="card stack">
        <h2>Team / Collectors</h2>
        <p>Active staff and field phlebotomists for {lab.lab_name}.</p>
        {members.map((m) => (
          <div className="between border-b border-orange-100 pb-2" key={m.id}>
            <div>
              <b>{m.display_name}</b>
              <p>{m.email || m.phone || m.user_id}</p>
            </div>
            <span className="badge capitalize">{m.role}</span>
          </div>
        ))}
      </section>
      {staff === "owner" && (
        <section className="card stack">
          <h2>Invite Staff / Collector</h2>
          <p>
            Generate a one-time invite code so staff can create their own login
            and join securely.
          </p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await createStaffInvite(lab.id, {
                  display_name: name,
                  role,
                });
                setName("");
                await refresh();
              }, "Invite code created");
            }}
          >
            <div className="pair">
              <label>
                Name
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Staff or collector name"
                />
              </label>
              <label>
                Role
                <select value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="collector">Collector (Phlebotomist)</option>
                  <option value="reception">Reception Desk</option>
                </select>
              </label>
            </div>
            <button disabled={busy} className="primary">
              <UserPlus />
              Generate Invite Code
            </button>
          </form>
          {invites.length > 0 && (
            <div className="stack">
              <h3>Generated Invites</h3>
              {invites.map((inv) => (
                <div
                  className="between flex-wrap border-b border-orange-100 pb-3 gap-2"
                  key={inv.id}
                >
                  <div>
                    <b className="select-all">{inv.invite_code}</b>
                    <p>
                      {inv.display_name} ·{" "}
                      <span className="capitalize">{inv.role}</span>
                      {inv.used_by ? " · Joined" : ""}
                    </p>
                  </div>
                  {!inv.used_by && (
                    <div className="row flex-wrap">
                      <button
                        type="button"
                        className="outline"
                        onClick={() => {
                          navigator.clipboard?.writeText(inv.invite_code);
                          notify("Invite code copied");
                        }}
                      >
                        <Copy />
                        Copy
                      </button>
                      <a
                        className="whatsapp-btn"
                        target="_blank"
                        rel="noopener noreferrer"
                        href={
                          "https://wa.me/?text=" +
                          encodeURIComponent(inviteText(inv))
                        }
                      >
                        <MessageCircle />
                        Share on WhatsApp
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

const tabs = {
  Bookings: { label: "Bookings", component: Bookings },
  Scanner: { label: "Scanner", component: Scanner },
  QrStandee: { label: "My QR & Link", component: QrStandee },
  Doctors: { label: "Doctors", component: Doctors },
  Catalog: { label: "Catalog", component: Catalog },
  Inventory: { label: "Inventory", component: Inventory },
  Team: { label: "Team / Collectors", component: Team },
  Telegram: { label: "Telegram Alerts", component: TelegramAlerts },
  Settings: { label: "Settings", component: Settings },
  Audit: { label: "Audit", component: Audit },
};

const ADMIN_LAST_USER_KEY = "truvitals.admin.lastUser";
const adminCacheKey = (userId) => "truvitals.admin.cache.v1." + userId;

function stripDataUrl(val) {
  return typeof val === "string" && val.startsWith("data:") ? "" : val;
}

function stripBookingForCache(b) {
  return {
    ...b,
    prescription_path: stripDataUrl(b.prescription_path),
    prescription: stripDataUrl(b.prescription),
    report_pdf_path: stripDataUrl(b.report_pdf_path),
    report: stripDataUrl(b.report),
    reports: {},
  };
}

function readAdminCache(preferredUserId) {
  try {
    const uid =
      preferredUserId || localStorage.getItem(ADMIN_LAST_USER_KEY) || "";
    if (!uid) return null;
    const raw = localStorage.getItem(adminCacheKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed?.user?.id ||
      parsed.user.id !== uid ||
      !parsed?.data?.lab ||
      !Array.isArray(parsed?.myLabs) ||
      !parsed.myLabs.length
    )
      return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeAdminCache(user, myLabs, chosen, data) {
  try {
    if (!user?.id || !chosen?.lab_id || !data?.lab) return;
    const stats = computeStats(data.bookings, data.inventory);
    const snapshot = {
      user,
      myLabs: myLabs.map((m) => ({
        lab_id: m.lab_id,
        role: m.role,
        display_name: m.display_name,
        lab: m.lab,
      })),
      activeLabId: chosen.lab_id,
      role: chosen.role,
      stats,
      data: {
        lab: data.lab,
        settings: data.settings,
        tests: data.tests || [],
        bookings: (data.bookings || []).slice(0, 30).map(stripBookingForCache),
        doctors: data.doctors || [],
        inventory: data.inventory || [],
        members: data.members || [],
        invites: data.invites || [],
        audit: [],
      },
      savedAt: Date.now(),
    };
    localStorage.setItem(adminCacheKey(user.id), JSON.stringify(snapshot));
    localStorage.setItem(ADMIN_LAST_USER_KEY, user.id);
  } catch {
    /* ignore storage quota failures */
  }
}

function clearAdminCache(userId) {
  try {
    const uid = userId || localStorage.getItem(ADMIN_LAST_USER_KEY);
    if (uid) localStorage.removeItem(adminCacheKey(uid));
    localStorage.removeItem(ADMIN_LAST_USER_KEY);
  } catch {
    /* ignore */
  }
}

export default function Admin({ notify }) {
  const [auth, setAuth] = useState(() => {
    const cached = readAdminCache();
    if (cached) {
      return {
        loading: false,
        refreshing: true,
        fromCache: true,
        user: cached.user,
        myLabs: cached.myLabs,
        activeLabId: cached.activeLabId,
        role: cached.role,
        stats: cached.stats,
        data: cached.data,
        error: "",
      };
    }
    return {
      loading: true,
      refreshing: false,
      fromCache: false,
      user: null,
      myLabs: [],
      activeLabId: "",
      role: null,
      stats: null,
      data: null,
      error: "",
    };
  });
  const [viewMode, setViewMode] = useState("desk");
  const [tab, setTab] = useState("Bookings");
  const [quick, showQuick] = useState(false);
  const version = useRef(0);

  const loadWorkspace = useCallback(
    async (preferredLabId) => {
      const id = ++version.current;
      try {
        const user = await currentUser();
        if (!user) {
          clearAdminCache();
          if (id === version.current)
            setAuth({
              loading: false,
              refreshing: false,
              fromCache: false,
              user: null,
              myLabs: [],
              activeLabId: "",
              role: null,
              stats: null,
              data: null,
              error: "",
            });
          return;
        }
        // If another user signed in on this device, clear prior user's cache view.
        const cachedForUser = readAdminCache(user.id);
        if (cachedForUser && id === version.current && !preferredLabId) {
          setAuth((prev) =>
            prev.data && prev.user?.id === user.id
              ? { ...prev, refreshing: true }
              : {
                  loading: false,
                  refreshing: true,
                  fromCache: true,
                  user: cachedForUser.user,
                  myLabs: cachedForUser.myLabs,
                  activeLabId: cachedForUser.activeLabId,
                  role: cachedForUser.role,
                  stats: cachedForUser.stats,
                  data: cachedForUser.data,
                  error: "",
                },
          );
        }
        const myLabs = await listMyLabs();
        if (!myLabs.length) {
          clearAdminCache(user.id);
          if (id === version.current)
            setAuth({
              loading: false,
              refreshing: false,
              fromCache: false,
              user,
              myLabs: [],
              activeLabId: "",
              role: null,
              stats: null,
              data: null,
              error: "",
            });
          return;
        }
        const wanted = preferredLabId || getSelectedLabId();
        const chosen = myLabs.find((m) => m.lab_id === wanted) || myLabs[0];
        setSelectedLabId(chosen.lab_id);
        const data = await loadData(chosen.role, chosen.lab_id);
        writeAdminCache(user, myLabs, chosen, data);
        if (id === version.current)
          setAuth({
            loading: false,
            refreshing: false,
            fromCache: false,
            user,
            myLabs,
            activeLabId: chosen.lab_id,
            role: chosen.role,
            stats: computeStats(data.bookings, data.inventory),
            data,
            error: "",
          });
      } catch (e) {
        if (id === version.current) {
          setAuth((prev) => {
            if (prev.data?.lab) {
              notify?.("Showing saved dashboard — refresh failed");
              return { ...prev, loading: false, refreshing: false };
            }
            return {
              ...prev,
              loading: false,
              refreshing: false,
              error: e.message,
            };
          });
        }
      }
    },
    [notify],
  );

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (!auth.activeLabId || !auth.role) return;
    const stop = watch(
      () => loadWorkspace(auth.activeLabId),
      auth.role,
      auth.activeLabId,
    );
    const onFocus = () => loadWorkspace(auth.activeLabId);
    window.addEventListener("focus", onFocus);
    return () => {
      stop.then((fn) => fn());
      window.removeEventListener("focus", onFocus);
    };
  }, [auth.activeLabId, auth.role, loadWorkspace]);

  const handleLogout = async () => {
    const uid = auth.user?.id;
    await logout();
    clearAdminCache(uid);
    setTab("Bookings");
    setViewMode("desk");
    await loadWorkspace();
  };

  if (auth.loading)
    return <div className="center min-h-screen">Loading portal…</div>;
  if (auth.error)
    return (
      <main className="center min-h-screen stack pad">
        <h2>Couldn’t load portal</h2>
        <p>{auth.error}</p>
        <button className="primary" onClick={() => loadWorkspace()}>
          Retry
        </button>
      </main>
    );
  if (!auth.user) return <Login onAuth={loadWorkspace} notify={notify} />;
  if (!auth.myLabs.length || !auth.data?.lab)
    return (
      <Onboarding
        user={auth.user}
        onDone={loadWorkspace}
        onSignOut={handleLogout}
        notify={notify}
      />
    );

  const staff = auth.role;
  const lab = auth.data.lab;
  const isOwner = staff === "owner";
  const allowed = isOwner
    ? Object.keys(tabs).filter((k) => k !== "Telegram")
    : staff === "reception"
      ? ["Bookings", "Scanner", "QrStandee", "Telegram"]
      : ["Bookings"];
  const current = allowed.includes(tab) ? tab : "Bookings";
  const View = tabs[current].component;
  const desk = isOwner ? viewMode === "desk" : staff !== "collector";

  return (
    <Context.Provider
      value={{
        ...auth.data,
        cachedStats: auth.fromCache ? auth.stats : null,
        active: auth.data.tests.filter((t) => t.active),
        notify,
        refresh: () => loadWorkspace(auth.activeLabId),
        staff,
      }}
    >
      <div className="admin">
        <header className="top">
          <div className="wrap between">
            <Logo lab={lab} to={"/l/" + lab.slug} />
            <div className="row flex-wrap">
              {auth.myLabs.length > 1 && (
                <select
                  aria-label="Switch lab"
                  value={auth.activeLabId}
                  onChange={(e) => {
                    setTab("Bookings");
                    setViewMode("desk");
                    loadWorkspace(e.target.value);
                  }}
                >
                  {auth.myLabs.map((m) => (
                    <option key={m.lab_id} value={m.lab_id}>
                      {m.lab.lab_name} ({m.role})
                    </option>
                  ))}
                </select>
              )}
              <Link className="outline" to={"/l/" + lab.slug}>
                <ExternalLink />
                <span>Lab Page</span>
              </Link>
              {auth.refreshing && <small className="badge">Syncing…</small>}
              {local && <small className="badge">Local demo</small>}
              <button
                className="icon"
                aria-label="Sign out"
                onClick={handleLogout}
              >
                <LogOut />
                Sign out
              </button>
            </div>
          </div>
        </header>
        <main className="wrap stack">
          <div className="between flex-wrap">
            {isOwner ? (
              <Switch
                options={{
                  desk: "Owner / Reception Desk",
                  collector: "Collector (Phlebotomist) View",
                }}
                value={viewMode}
                set={setViewMode}
              />
            ) : (
              <h2 className="capitalize">
                {staff} · {lab.lab_name}
              </h2>
            )}
            {desk && (
              <button className="primary" onClick={() => showQuick(true)}>
                <Plus />
                Quick Booking
              </button>
            )}
          </div>
          {desk ? (
            <>
              {isOwner && <Metrics />}
              <div className="adminTabs">
                {allowed.map((k) => (
                  <button
                    aria-pressed={current === k}
                    key={k}
                    onClick={() => setTab(k)}
                  >
                    {tabs[k].label}
                  </button>
                ))}
              </div>
              <View key={lab.id} />
            </>
          ) : (
            <>
              <h2>Active home collections</h2>
              <Bookings collector />
            </>
          )}
        </main>
        {quick && desk && (
          <Quick
            close={() => showQuick(false)}
            done={() => {
              setTab("Bookings");
              showQuick(false);
            }}
          />
        )}
      </div>
    </Context.Provider>
  );
}
