import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  QrCode,
  ArrowRight,
  LockKeyhole,
  ShieldCheck,
  FileDown,
  Users,
  ReceiptText,
  Truck,
  Stethoscope,
  PackageCheck,
  Building2,
  MapPin,
  Phone,
  IndianRupee,
  ExternalLink,
  CheckCircle2,
} from "lucide-react";
import { Logo } from "./ui";
import { listDemoLabs, local } from "./lib/dataService";
import { demoLabs, money } from "./lib/model";

const steps = [
  {
    icon: QrCode,
    title: "Share Your Lab QR",
    text: "Each lab gets an isolated /l/your-slug booking link with custom name, logo, catalog, address, WhatsApp number, and home-collection fees.",
  },
  {
    icon: Users,
    title: "Patients Book & Track",
    text: "Test tray, family discounts (10% / 15%), PIN slot limits, compressed prescription photos, and booking-code live sample tracking.",
  },
  {
    icon: FileDown,
    title: "Operate & Deliver PDFs",
    text: "Assign collectors, generate UPI QR bills, manage doctor referrals and low-stock kits, and deliver PDF reports directly — zero clinical interpretation.",
  },
];

const features = [
  {
    icon: Building2,
    title: "Isolated Multi-Tenant Labs",
    text: "Strict per-lab data boundaries across catalogs, bookings, doctors, inventory, staff roles, and private report buckets.",
    tone: "c1",
  },
  {
    icon: ReceiptText,
    title: "Bills & UPI QR Codes",
    text: "Instant itemized invoices with each lab's own UPI ID, home-collection fee rules, printable bills, and WhatsApp share links.",
    tone: "c4",
  },
  {
    icon: Truck,
    title: "Collector Mobile View",
    text: "Field phlebotomists see only assigned home visits with one-tap call, Google Maps pin, payment collection, and sample pickup.",
    tone: "c3",
  },
  {
    icon: Stethoscope,
    title: "Doctor Referral Ledger",
    text: "Track referring doctors and clinics per lab with patient counts, billing totals, and one-click CSV export.",
    tone: "c2",
  },
  {
    icon: PackageCheck,
    title: "Inventory & Expiry Alerts",
    text: "Monitor vials, syringes, and test kits with low-stock thresholds, batch tracking, and 30-day expiry warnings.",
    tone: "c5",
  },
  {
    icon: FileDown,
    title: "Direct PDF Delivery Only",
    text: "Zero automated report analysis or diagnosis. Patients verify ownership and download their lab-uploaded PDF directly.",
    tone: "c0",
  },
];

export default function Landing() {
  const [labs, setLabs] = useState(demoLabs);

  useEffect(() => {
    let alive = true;
    listDemoLabs()
      .then((rows) => {
        if (alive && rows?.length) setLabs(rows);
      })
      .catch(() => {
        /* keep default preview metadata */
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <>
      <header className="top">
        <div className="wrap between">
          <Logo />
          <nav>
            <a href="#workflow">Workflow</a>
            <a href="#demos">Live Demos</a>
            <a href="#features">Features</a>
          </nav>
          <div className="row">
            {local && <small className="badge">Local Demo Mode</small>}
            <Link className="primary" to="/admin">
              <LockKeyhole />
              <span>Lab Owner Login / Register</span>
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="photo" />
          <div className="wrap">
            <span className="badge mb-4">Multi-Tenant Pathology Lab SaaS</span>
            <h1>
              Your Lab. Your QR.
              <br />
              <span>Online in Minutes.</span>
            </h1>
            <p className="max-w-xl">
              Launch a branded booking page and operations console for every
              pathology lab — catalog, family discounts, sample tracker, UPI QR
              billing, collector app, and direct PDF delivery.
            </p>
            <div className="row flex-wrap gap-3">
              <Link className="primary" to="/admin">
                <LockKeyhole />
                Lab Owner Login / Register
                <ArrowRight />
              </Link>
              <Link className="outline" to="/l/truvitals-demo">
                <QrCode />
                Preview TruVitals Demo
              </Link>
              <Link className="outline" to="/l/citycare-demo">
                <QrCode />
                Preview CityCare Demo
              </Link>
            </div>
            <div className="trust">
              <div>
                <ShieldCheck />
                <span>
                  Tenant-Isolated
                  <br />
                  Data &amp; Storage
                </span>
              </div>
              <div>
                <QrCode />
                <span>
                  Unique QR Link
                  <br />
                  Per Lab
                </span>
              </div>
              <div>
                <FileDown />
                <span>
                  Direct PDF Only
                  <br />
                  No Diagnosis
                </span>
              </div>
            </div>
          </div>
        </section>

        <section id="workflow" className="wrap catalog">
          <div className="mb-6">
            <h2>How the QR + Lab App workflow works</h2>
            <p>
              Built for Indian pathology labs replacing paper registers and
              scattered WhatsApp threads.
            </p>
          </div>
          <div className="gridcards">
            {steps.map(({ icon: Icon, title, text }, idx) => (
              <article className="card stack" key={title}>
                <div className="between">
                  <span className={"tile c" + (idx === 0 ? 4 : idx === 1 ? 1 : 2)}>
                    <Icon />
                  </span>
                  <span className="badge">Step {idx + 1}</span>
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="demos" className="wrap catalog">
          <div className="between flex-wrap mb-6">
            <div>
              <h2>Live Demo Labs</h2>
              <p>
                Open both storefronts to test separate catalogs, UPI IDs, home
                collection rules, addresses, and booking isolation.
              </p>
            </div>
            <Link className="textbtn" to="/admin">
              Test Staff Portal <ArrowRight />
            </Link>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {labs.map((lab, idx) => (
              <article className="card stack" key={lab.slug}>
                <div className="between start flex-wrap">
                  <div className="row">
                    <span className={"tile c" + (idx === 0 ? 4 : 1)}>
                      <Building2 />
                    </span>
                    <div>
                      <h3>{lab.lab_name}</h3>
                      <p>{lab.tagline}</p>
                    </div>
                  </div>
                  <span className="badge">/l/{lab.slug}</span>
                </div>
                <div className="price stack">
                  <div className="row">
                    <MapPin />
                    <span>
                      {lab.address}
                      {lab.city ? ", " + lab.city : ""}
                    </span>
                  </div>
                  <div className="row">
                    <Phone />
                    <span>+91 {lab.whatsapp_number || lab.phone}</span>
                  </div>
                  <div className="row">
                    <IndianRupee />
                    <span>
                      UPI: <b>{lab.upi_id}</b> · Home visit free from{" "}
                      {money(lab.home_fee_free_above)} (else{" "}
                      {money(lab.home_fee_amount)})
                    </span>
                  </div>
                </div>
                <div className="between flex-wrap">
                  <Link className="primary" to={"/l/" + lab.slug}>
                    <ExternalLink />
                    Open {lab.city || "Lab"} Demo
                  </Link>
                  <small className="row">
                    <CheckCircle2 />
                    Isolated catalog &amp; bookings
                  </small>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="features" className="wrap catalog">
          <div className="mb-6">
            <h2>Everything a lab needs day to day</h2>
            <p>
              Strict administrative workflows only — zero medical report
              analysis or clinical interpretation anywhere in the platform.
            </p>
          </div>
          <div className="gridcards">
            {features.map(({ icon: Icon, title, text, tone }) => (
              <article className="card stack" key={title}>
                <span className={"tile " + tone}>
                  <Icon />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="wrap banner between flex-wrap">
          <div>
            <h2>Ready to manage your lab?</h2>
            <p>
              Sign in as a demo owner, reception desk, or field collector — or
              register a brand-new lab workspace.
            </p>
          </div>
          <Link className="primary" to="/admin">
            <LockKeyhole />
            Lab Owner Login / Register
          </Link>
        </section>
      </main>

      <footer>
        <div className="wrap between flex-wrap">
          <Logo />
          <div className="row flex-wrap">
            <Link to="/l/truvitals-demo">TruVitals Demo</Link>
            <Link to="/l/citycare-demo">CityCare Demo</Link>
            <Link to="/admin">Lab Owner Login / Register</Link>
          </div>
          <small>Direct PDF report delivery only · Non-clinical software</small>
        </div>
      </footer>
    </>
  );
}
