import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ShoppingBag,
  Search,
  Sparkles,
  Clock3,
  ShieldCheck,
  FileCheck2,
  Menu,
  X,
  Plus,
  Check,
  Info,
  ArrowUpDown,
  LayoutGrid,
  Flame,
  Droplet,
  Thermometer,
  HeartPulse,
  Activity,
  Sun,
  Venus,
  PersonStanding,
  TestTubeDiagonal,
  Boxes,
  FlaskConical,
  LockKeyhole,
  FileUp,
  Microscope,
  Timer,
  ArrowRight,
  Pill,
  Beaker,
  TestTubes,
  MapPin,
  Phone,
  MessageCircle,
  Building2,
} from "lucide-react";
import { Context, Logo, Modal, useLab } from "./ui";
import { categories, money } from "./lib/model";
import { ai, loadLabPublicData, watch } from "./lib/dataService";
import { findTests, normalize } from "./lib/finder";
import { Tray, Prescription, Tracker, Chat, Receipt } from "./Visitors";

const chipIcons = [
  LayoutGrid,
  Flame,
  Droplet,
  Thermometer,
  HeartPulse,
  Activity,
  Sun,
  Venus,
  PersonStanding,
];
const icons = {
  cbc: TestTubes,
  fbs: Droplet,
  ppbs: Activity,
  hba1c: HeartPulse,
  thyroid: FlaskConical,
  lipid: HeartPulse,
  lft: Beaker,
  kft: Microscope,
  vitd: Sun,
  b12: Pill,
};

function Card({ t, added, toggle, details }) {
  const Icon = icons[t.id] || (t.mrp ? Boxes : TestTubeDiagonal);
  return (
    <article className="card test">
      <div className="row start">
        <span className={"tile c" + (t.position % 6)}>
          <Icon />
        </span>
        <div className="min-w-0">
          <h3>{t.name}</h3>
          <div className="meta">
            <Clock3 />
            {t.tat}
            <i />
            {t.sample}
          </div>
        </div>
      </div>
      {t.mrp && (
        <button className="textbtn" onClick={details}>
          {t.parameters ? t.parameters + "+ Parameters · " : ""}View Included
          Tests <ArrowRight />
        </button>
      )}
      <div className="between">
        <div className="row">
          <strong>{money(t.price)}</strong>
          {t.mrp && (
            <>
              <s>{money(t.mrp)}</s>
              <small className="badge">
                {Math.round(100 * (1 - t.price / t.mrp))}% off
              </small>
            </>
          )}
        </div>
        <button className="prep" onClick={details}>
          <Info /> Prep Info
        </button>
      </div>
      <button
        className={added ? "primary" : "add"}
        aria-pressed={added}
        onClick={toggle}
      >
        {added ? (
          <>
            <Check /> Added
          </>
        ) : (
          <>
            <Plus /> Add to Tray
          </>
        )}
      </button>
    </article>
  );
}

function Storefront() {
  const { lab, active, notify } = useLab();
  const initial = new URLSearchParams(window.location.search).get("track");
  const hashTrack = window.location.hash === "#track";
  const trayKey = "tray." + lab.slug;
  const [modal, setModal] = useState(initial || hashTrack ? "track" : ""),
    [menu, setMenu] = useState(false);
  const [tray, setTray] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(trayKey) || "[]");
    } catch {
      return [];
    }
  });
  const [q, setQ] = useState(""),
    [category, setCategory] = useState("All"),
    [pack, setPack] = useState(false),
    [sort, setSort] = useState("default");
  const [smart, setSmart] = useState(false),
    [result, setResult] = useState(null);
  const search = useRef(),
    section = useRef();

  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === "#track") setModal("track");
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    try {
      setTray(JSON.parse(localStorage.getItem(trayKey) || "[]"));
    } catch {
      setTray([]);
    }
  }, [trayKey]);

  const items = active.filter((t) => tray.includes(t.id));
  const toggle = (t) => {
    const removing = tray.includes(t.id);
    setTray(removing ? tray.filter((id) => id !== t.id) : [...tray, t.id]);
    notify(removing ? "Removed from tray" : t.name + " added to tray");
  };
  useEffect(() => {
    localStorage.setItem(trayKey, JSON.stringify(tray));
  }, [tray, trayKey]);
  useEffect(() => {
    setResult(null);
    if (!q.trim() || !smart) return;
    let valid = true;
    const timer = setTimeout(
      () =>
        ai("smart_search", q, {
          labId: lab.id,
          labName: lab.lab_name,
          catalog: active.map(({ id, name, prep, keywords, price }) => ({
            id,
            name,
            prep,
            keywords,
            price,
          })),
        })
          .then((r) => {
            if (valid) setResult(r);
          })
          .catch(() => {
            if (valid) setResult({ fallback: true });
          }),
      400,
    );
    return () => {
      valid = false;
      clearTimeout(timer);
    };
  }, [q, smart, lab.id]);

  const matched = result?.ids?.length
    ? active.filter((t) => result.ids.includes(t.id))
    : findTests(q, active, smart);
  const filtered = matched.filter(
    (t) =>
      category === "All" ||
      (category === "Popular" ? t.popular : t.category === category),
  );
  const showBoth = !!normalize(q) || category !== "All";
  const visible = filtered.filter((t) => showBoth || !!t.mrp === pack);
  if (sort !== "default")
    visible.sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : (a.price - b.price) * (sort === "asc" ? 1 : -1),
    );

  function browse(packages, scroll = true) {
    setMenu(false);
    setPack(packages);
    setCategory("All");
    setQ("");
    if (scroll) section.current.scrollIntoView({ behavior: "smooth" });
  }
  function open(name) {
    setMenu(false);
    setModal(name);
  }
  function close() {
    setModal("");
    if (initial || window.location.hash === "#track")
      window.history.replaceState({}, "", window.location.pathname);
  }
  const booked = (b) => {
    if (!b.prescription_path && !b.prescription) setTray([]);
    setModal({ receipt: b });
  };

  const whatsappNumber = lab.whatsapp_number || lab.phone;
  const nav = (
    <>
      <button onClick={() => browse(false)}>Tests</button>
      <button onClick={() => browse(true)}>Packages</button>
      <button onClick={() => open("track")}>
        <MapPin />
        Track Sample
      </button>
      <button onClick={() => open("upload")}>
        <FileUp />
        Upload Prescription
      </button>
    </>
  );

  return (
    <>
      <header className="top">
        <div className="wrap between">
          <Logo lab={lab} to={"/l/" + lab.slug} />
          <nav>{nav}</nav>
          <div className="row">
            <Link className="staff" to="/admin">
              <LockKeyhole /> Staff Login
            </Link>
            <button
              className="primary tray"
              onClick={() => open("tray")}
              aria-label={"Test Tray " + items.length}
            >
              <ShoppingBag />
              <span>Test Tray</span>
              <b>{items.length}</b>
            </button>
            <button
              className="icon mobile"
              aria-label="Menu"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {menu && (
          <div className="mobilemenu">
            {nav}
            <Link to="/admin">Staff Login</Link>
          </div>
        )}
      </header>
      <main>
        <section className="hero">
          <div className="photo" />
          <div className="wrap">
            {lab.city && (
              <span className="badge mb-3">
                <MapPin className="w-3.5 h-3.5" />
                {lab.city}
                {lab.address ? " · " + lab.address : ""}
              </span>
            )}
            <h1>
              {(() => {
                const raw = String(lab.tagline || "Accurate Reports. Zero Wait.").trim();
                const dot = raw.indexOf(".");
                const second = dot >= 0 ? raw.slice(dot + 1).trim() : "";
                if (dot >= 0 && second) {
                  return (
                    <>
                      {raw.slice(0, dot + 1)}
                      <br />
                      <span>{second}</span>
                    </>
                  );
                }
                const words = raw.split(/\s+/);
                const splitAt = Math.ceil(words.length / 2);
                return (
                  <>
                    {words.slice(0, splitAt).join(" ")}
                    {words.length > 1 && (
                      <>
                        <br />
                        <span>{words.slice(splitAt).join(" ")}</span>
                      </>
                    )}
                  </>
                );
              })()}
            </h1>
            <p>
              Book tests and health packages at <b>{lab.lab_name}</b>. Home
              collection free from {money(lab.home_fee_free_above)} (otherwise{" "}
              {money(lab.home_fee_amount)}).
            </p>
            <div className={"searchbar " + (smart ? "smart" : "")}>
              <Search />
              <input
                ref={search}
                type="text"
                aria-label="Search tests"
                placeholder={
                  smart
                    ? "Try “sugar aur thyroid”…"
                    : "Search tests & packages…"
                }
                value={q}
                maxLength={150}
                onChange={(e) => {
                  setQ(e.target.value);
                  setCategory("All");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter")
                    section.current.scrollIntoView({ behavior: "smooth" });
                }}
              />
              {q && (
                <button
                  className="icon"
                  aria-label="Clear search"
                  onClick={() => setQ("")}
                >
                  <X />
                </button>
              )}
              <button
                className="finder"
                aria-pressed={smart}
                onClick={() => {
                  setSmart(!smart);
                  search.current.focus();
                }}
              >
                <Sparkles /> <span>AI Smart Finder</span>
                <i />
              </button>
            </div>
            <div className="trust">
              <div>
                <Timer />
                <span>
                  60-Min Home
                  <br />
                  Collection
                </span>
              </div>
              <div>
                <ShieldCheck />
                <span>
                  Certified Lab
                  <br />
                  Standards
                </span>
              </div>
              <div>
                <FileCheck2 />
                <span>
                  Direct PDF
                  <br />
                  Report Download
                </span>
              </div>
            </div>
          </div>
        </section>
        <section className="wrap catalog" ref={section}>
          <div className="between tabs">
            <div className="row">
              <button aria-pressed={!pack} onClick={() => browse(false, false)}>
                <TestTubeDiagonal />
                Individual Tests
              </button>
              <button aria-pressed={pack} onClick={() => browse(true, false)}>
                <Boxes />
                Health Packages
              </button>
            </div>
            <label className="sort">
              <ArrowUpDown />
              <select
                aria-label="Sort by"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="default">Sort by</option>
                <option value="asc">Price · Low to high</option>
                <option value="desc">Price · High to low</option>
                <option value="name">Name · A to Z</option>
              </select>
            </label>
          </div>
          <div className="chips">
            {categories.map((c, i) => {
              const Icon = chipIcons[i];
              return (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  aria-pressed={category === c}
                >
                  <Icon />
                  {c}
                </button>
              );
            })}
          </div>
          {(smart || showBoth) && (
            <div className="between mb-4 flex-wrap">
              <b>
                {visible.length}{" "}
                {showBoth
                  ? "matches across tests and packages"
                  : pack
                    ? "packages"
                    : "tests"}
              </b>
              {smart && (
                <small className="saffron">
                  {!q
                    ? "Smart Finder · Enter test names"
                    : !result
                      ? "Matching…"
                      : result.fallback
                        ? "Local fallback · " +
                          (visible
                            .slice(0, 2)
                            .map((t) => t.name + " · " + t.prep)
                            .join(" · ") || "Smart Finder")
                        : "Gemini AI · " +
                          (result.tips?.join(" · ") || "Smart Finder")}
                </small>
              )}
            </div>
          )}
          <div className="gridcards">
            {visible.map((t) => (
              <Card
                key={t.id}
                t={t}
                added={tray.includes(t.id)}
                toggle={() => toggle(t)}
                details={() => open({ test: t })}
              />
            ))}
          </div>
          {!visible.length && (
            <div className="center stack">
              <Search />
              <h3>No matches found</h3>
              <button className="outline" onClick={() => browse(false, false)}>
                Clear filters
              </button>
            </div>
          )}
        </section>
        <section className="wrap banner between flex-wrap">
          <div>
            <h2>Have a prescription?</h2>
            <p>
              Send a photo and {lab.lab_name} will confirm your tests and price.
            </p>
          </div>
          <button className="primary" onClick={() => open("upload")}>
            <FileUp />
            Upload Prescription
          </button>
        </section>
      </main>
      <footer>
        <div className="wrap stack">
          <div className="between flex-wrap">
            <Logo lab={lab} to={"/l/" + lab.slug} />
            <div className="row flex-wrap">{nav}</div>
            <Link to="/admin">Staff Login</Link>
          </div>
          <div className="between flex-wrap border-t border-orange-100 pt-4">
            <small>
              {lab.address}
              {lab.city ? ", " + lab.city : ""}
            </small>
            <div className="row flex-wrap">
              <a className="textbtn" href={"tel:+91" + lab.phone}>
                <Phone /> +91 {lab.phone}
              </a>
              <a
                className="textbtn"
                target="_blank"
                rel="noopener noreferrer"
                href={
                  "https://wa.me/91" +
                  whatsappNumber +
                  "?text=" +
                  encodeURIComponent("Namaste " + lab.lab_name + "!")
                }
              >
                <MessageCircle /> WhatsApp
              </a>
            </div>
          </div>
        </div>
      </footer>
      <Chat track={() => open("track")} />
      {modal.test && (
        <Modal title={modal.test.name} close={close}>
          <h3>Prep Info</h3>
          <p>{modal.test.prep}</p>
          <p>
            {modal.test.sample} · {modal.test.tat}
          </p>
          {!!modal.test.mrp && (
            <>
              <h3>Included tests</h3>
              <ul>
                {modal.test.included.map((x) => (
                  <li className="row py-1" key={x}>
                    <Check className="kesariya" />
                    {x}
                  </li>
                ))}
              </ul>
            </>
          )}
          <button
            className="primary"
            onClick={() => {
              toggle(modal.test);
              close();
            }}
          >
            {tray.includes(modal.test.id) ? "Remove from Tray" : "Add to Tray"}{" "}
            · {money(modal.test.price)}
          </button>
        </Modal>
      )}
      {modal === "tray" && (
        <Tray items={items} close={close} toggle={toggle} booked={booked} />
      )}
      {modal === "upload" && <Prescription close={close} booked={booked} />}
      {modal === "track" && <Tracker close={close} initial={initial} />}
      {modal.receipt && (
        <Receipt
          booking={modal.receipt}
          close={close}
          track={() => setModal({ track: modal.receipt.id })}
        />
      )}
      {modal.track && <Tracker close={close} initial={modal.track} />}
    </>
  );
}

export default function Public({ notify }) {
  const { labSlug } = useParams();
  const [state, setState] = useState({ status: "loading", data: null, error: "" });
  const version = useRef(0);

  const load = useCallback(async () => {
    const id = ++version.current;
    try {
      const data = await loadLabPublicData(labSlug);
      if (id !== version.current) return;
      if (!data) setState({ status: "not_found", data: null, error: "" });
      else setState({ status: "ready", data, error: "" });
    } catch (e) {
      if (id === version.current)
        setState({ status: "error", data: null, error: e.message });
    }
  }, [labSlug]);

  useEffect(() => {
    setState({ status: "loading", data: null, error: "" });
    load();
  }, [load]);

  const activeLabId = state.data?.lab?.id;
  useEffect(() => {
    if (!activeLabId) return;
    const stop = watch(load, false, activeLabId);
    window.addEventListener("focus", load);
    return () => {
      stop.then((fn) => fn());
      window.removeEventListener("focus", load);
    };
  }, [activeLabId, load]);

  if (state.status === "loading")
    return <div className="center min-h-screen">Loading lab…</div>;

  if (state.status === "error")
    return (
      <main className="center min-h-screen stack pad">
        <Building2 size={44} className="kesariya" />
        <h2>Couldn’t load this lab</h2>
        <p>{state.error}</p>
        <div className="row">
          <button className="primary" onClick={load}>
            Retry
          </button>
          <Link className="outline" to="/">
            Back to Home
          </Link>
        </div>
      </main>
    );

  if (state.status === "not_found")
    return (
      <main className="center min-h-screen stack pad">
        <span className="tile c0 mx-auto">
          <Building2 />
        </span>
        <h2>Lab Not Found or Inactive</h2>
        <p>
          We couldn’t find an active pathology lab at <b>/l/{labSlug}</b>.
          Check the QR code or link with your lab reception.
        </p>
        <div className="row flex-wrap justify-center">
          <Link className="primary" to="/">
            Back to Home
          </Link>
          <Link className="outline" to="/l/truvitals-demo">
            TruVitals Demo
          </Link>
          <Link className="outline" to="/l/citycare-demo">
            CityCare Demo
          </Link>
        </div>
      </main>
    );

  return (
    <Context.Provider
      value={{
        ...state.data,
        notify,
        refresh: load,
        staff: false,
      }}
    >
      <Storefront />
    </Context.Provider>
  );
}
