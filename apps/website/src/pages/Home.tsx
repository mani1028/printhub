import { FilePenLine, Monitor, QrCode, ShieldCheck, TicketCheck, Wifi } from "lucide-react";
import { HeroField } from "../HeroField";
import { Link } from "../Link";
import { FEATURES, STEPS } from "../content";

const STRIP = [
  [QrCode, "QR upload", "Scan and send"],
  [FilePenLine, "Document editor", "View and adjust pages"],
  [Monitor, "Multi-device", "Works across shop PCs"],
  [Wifi, "Shop Wi-Fi", "Upload stays on the local network"],
] as const;

export function Home() {
  return (
    <main>
      <section className="hero-landing" aria-labelledby="hero-title">
        <HeroField />
        <div className="hero-wrap">
          <div className="hero-copy">
            <p className="hero-pill hero-enter"><span className="hero-pill-dot" aria-hidden /> Free for Xerox &amp; internet shops</p>
            <h1 id="hero-title" className="hero-title hero-enter">
              <span>Your printer.</span>
              <span>Just smarter.</span>
            </h1>
            <p className="hero-lead hero-enter">Customers scan a QR, send a file, you print from the shop PC — documents never leave your computer.</p>
            <div className="hero-actions hero-enter">
              <Link to="/download" className="hero-btn hero-btn-solid btn">Download free →</Link>
              <Link to="/features" className="hero-btn hero-btn-ghost">See features</Link>
            </div>
            <ul className="hero-stats hero-enter">
              <li><strong>0₹</strong><span>Subscription fee</span></li>
              <li><strong>&lt;3s</strong><span>QR to upload</span></li>
              <li><strong>100%</strong><span>Files stay on PC</span></li>
            </ul>
          </div>

          <div className="hero-scene">
            <img className="hero-device hero-printer" src="/hero/printer.png?v=4" alt="Shop printer with a page in the output tray" />
            <img className="hero-device hero-computer" src="/hero/computer.png?v=4" alt="PrintHub print queue on the shop computer" />
            <svg className="hero-path" viewBox="0 0 640 520" aria-hidden="true">
              <path d="M500 455 C 585 430, 632 350, 608 275 C 586 210, 530 188, 562 252 C 596 318, 560 392, 508 432" />
            </svg>
            <img className="hero-device hero-phone" src="/hero/phone.png?v=4" alt="Phone showing the PrintHub QR upload screen" />
            <span className="hero-float hero-doc" aria-hidden="true">
              <svg viewBox="0 0 48 56" width="42" height="48" aria-hidden="true">
                <rect x="4" y="3" width="32" height="44" rx="4" fill="#fff" stroke="#c5d7f2" />
                <path d="M28 3v10h10" fill="#e8f2ff" stroke="#c5d7f2" />
                <path d="M12 22h18M12 28h14M12 34h16" stroke="#7aa7e8" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </span>
            <span className="hero-float hero-qr" aria-hidden="true">
              <QrCode size={22} />
            </span>
            <div className="hero-chip hero-chip-scan">
              <span className="hero-chip-icon"><QrCode size={16} aria-hidden /></span>
              <span><b>Customer scan</b><small>QR connected</small></span>
              <i className="hero-chip-dot" />
            </div>
            <div className="hero-chip hero-chip-ready">
              <span className="hero-chip-icon ok"><TicketCheck size={16} aria-hidden /></span>
              <span><b>Job ready</b><small>Assignment.pdf · 4 pages</small></span>
            </div>
            <div className="hero-chip hero-chip-private">
              <span className="hero-chip-icon"><ShieldCheck size={16} aria-hidden /></span>
              <span><b>Private &amp; local</b><small>Files never uploaded</small></span>
            </div>
          </div>
        </div>

        <ul className="hero-strip">
          {STRIP.map(([Icon, title, detail]) => (
            <li key={title}>
              <span className="hero-strip-icon"><Icon size={18} aria-hidden /></span>
              <span>
                <strong>{title}</strong>
                <span>{detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>From the counter QR to the printed page</h2>
          <Link to="/how-it-works" className="text-link">See the full flow</Link>
        </div>
        <ol className="flow-list">
          {STEPS.map(([title, detail], i) => (
            <li key={title}>
              <span>{i + 1}</span>
              <div>
                <h3>{title}</h3>
                <p>{detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Built for the shop counter</h2>
          <Link to="/features" className="text-link">All features</Link>
        </div>
        <div className="feature-rows">
          {FEATURES.slice(0, 3).map(([title, detail], i) => (
            <article className={i % 2 ? "feature-row is-flip" : "feature-row"} key={title}>
              <img src={i === 0 ? "/hero/phone.png?v=4" : i === 1 ? "/hero/computer.png?v=4" : "/hero/printer.png?v=4"} alt={i === 0 ? "Phone showing the PrintHub QR upload screen" : i === 1 ? "PrintHub print queue on the shop computer" : "Shop printer with a page in the output tray"} />
              <div>
                <h3>{title}</h3>
                <p>{detail}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="cta-band" aria-labelledby="home-cta">
        <h2 id="home-cta">Install PrintHub on the shop PC</h2>
        <p>Free desktop app. Customers upload from the phone browser. Files stay on your computer.</p>
        <div className="hero-actions">
          <Link to="/download" className="btn">Download free</Link>
          <Link to="/register" className="btn ghost">Create free account</Link>
        </div>
      </section>
    </main>
  );
}
