import {
  ArrowRight,
  Check,
  IndianRupee,
  QrCode,
  ShieldCheck,
  Smartphone,
  TicketCheck,
  Wifi,
} from "lucide-react";
import { HeroField } from "../HeroField";
import { Link } from "../Link";
import { FAQ, FEATURE_GROUPS, HOME_FEATURES, STEPS } from "../content";
import { AdSlot } from "../components/AdSlot";
import type { AppRemoteConfig } from "../lib/api";

const STRIP = [
  [QrCode, "QR upload", "Scan and send"],
  [Smartphone, "Phone counter", "Print, mark Paid & Done"],
  [IndianRupee, "UPI pay", "GPay, PhonePe, Paytm"],
  [Wifi, "Mobile data or Wi-Fi", "Always-on shop link"],
] as const;

export function Home({ config }: { config?: AppRemoteConfig }) {
  return (
    <main>
      <section className="hero-landing" aria-labelledby="hero-title">
        <HeroField />
        <div className="hero-wrap">
          <div className="hero-copy">
            <p className="hero-pill hero-enter"><span className="hero-pill-dot" aria-hidden /> Free for Xerox &amp; internet shops</p>
            <h1 id="hero-title" className="hero-title hero-enter">
              <span>Your printer.</span>{" "}
              <span>Just smarter.</span>
            </h1>
            <p className="hero-lead hero-enter">Customers scan your shop QR and upload from anywhere. You print from the PC or your phone, get paid by UPI, and keep every file on your own computer.</p>
            <div className="hero-actions hero-enter">
              <Link to="/download" className="hero-btn hero-btn-solid btn">Download free →</Link>
              <Link to="/features" className="hero-btn hero-btn-ghost">See features</Link>
            </div>
            <ul className="hero-stats hero-enter">
              <li><strong>₹0</strong><span>Subscription fee</span></li>
              <li><strong>&lt;3s</strong><span>QR to upload</span></li>
              <li><strong>100%</strong><span>Free &amp; local-first</span></li>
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
              <span><b>Customer scan</b><small>Mobile data or Wi-Fi</small></span>
              <i className="hero-chip-dot" />
            </div>
            <div className="hero-chip hero-chip-ready">
              <span className="hero-chip-icon ok"><TicketCheck size={16} aria-hidden /></span>
              <span><b>Job ready</b><small>Assignment.pdf · 4 pages</small></span>
            </div>
            <div className="hero-chip hero-chip-private">
              <span className="hero-chip-icon"><ShieldCheck size={16} aria-hidden /></span>
              <span><b>Private &amp; local</b><small>Encrypted, stored on your PC</small></span>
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

      <div className="mk">
        <section className="mk-new-templates" aria-labelledby="new-templates-title">
          <div className="mk-container mk-new-templates-in">
            <div className="mk-new-templates-copy">
              <p className="mk-kicker">New: free document templates</p>
              <h2 id="new-templates-title">Fill in and print 52 ready-made documents</h2>
              <p>Resumes, affidavits, rent agreements, police complaints, and letters. Selected templates are available in Hindi and Telugu, and what you type stays in the browser unless you send the document to a shop.</p>
              <Link to="/templates" className="mk-btn mk-btn-primary">Browse free templates <ArrowRight size={17} aria-hidden /></Link>
            </div>
            <Link to="/templates" className="mk-new-templates-pics" aria-label="See free document templates">
              <img src="/template-thumbs/resume-fresher.webp" alt="" width={300} height={424} loading="lazy" decoding="async" />
              <img src="/template-thumbs/rent-agreement-11-months.webp" alt="" width={300} height={424} loading="lazy" decoding="async" />
              <img src="/template-thumbs/affidavit-self-declaration.webp" alt="" width={300} height={424} loading="lazy" decoding="async" />
            </Link>
          </div>
        </section>

        <section className="mk-section mk-showcase" id="features" aria-labelledby="features-title">
          <div className="mk-container">
            <div className="mk-head">
              <p className="mk-kicker">Features</p>
              <h2 id="features-title">Everything your counter needs, in one app</h2>
              <p>From receiving files to printing, getting paid, and closing the day, PrintHub keeps the whole counter organised.</p>
            </div>
            <div className="mk-bento">
              {HOME_FEATURES.map(({ icon: Icon, title, text, points, chip }) => (
                <article className="mk-bento-card" key={title}>
                  <span className="mk-icon mk-bento-icon"><Icon size={22} aria-hidden /></span>
                  <h3>{title}</h3>
                  <p className="mk-bento-text">{text}</p>
                  <ul className="mk-bento-points">
                    {points.map((pt) => (
                      <li key={pt}><Check size={15} strokeWidth={2.5} aria-hidden /><span>{pt}</span></li>
                    ))}
                  </ul>
                  <p className="mk-chip">{chip}</p>
                </article>
              ))}
            </div>
            <p className="mk-center mk-showcase-more">
              <Link to="/features" className="mk-textlink">Explore all {FEATURE_GROUPS.length} feature areas <ArrowRight size={15} aria-hidden /></Link>
            </p>
          </div>
        </section>

        {config && <AdSlot slot="website_midpage" config={config} className="web-ad-midpage" />}

        <section className="mk-section mk-section-soft" aria-labelledby="steps-title">
          <div className="mk-container">
            <div className="mk-head">
              <p className="mk-kicker">How it works</p>
              <h2 id="steps-title">Up and running in 3 simple steps</h2>
            </div>
            <ol className="mk-steps">
              {STEPS.map(([title, detail], n) => (
                <li key={title}>
                  <span className="mk-step-num">{n + 1}</span>
                  <h3>{title}</h3>
                  <p>{detail}</p>
                </li>
              ))}
            </ol>
            <p className="mk-center"><Link to="/how-it-works" className="mk-textlink">See the full flow <ArrowRight size={15} aria-hidden /></Link></p>
          </div>
        </section>
        <section className="mk-section" id="pricing" aria-labelledby="pricing-title">
          <div className="mk-container mk-pricing-grid">
            <div className="mk-price-card">
              <p className="mk-kicker">Pricing</p>
              <h2 id="pricing-title">Free forever</h2>
              <p className="mk-price"><strong>₹0</strong><span>/ month</span></p>
              <p className="mk-price-sub">₹0 per print · No subscription</p>
              <ul className="mk-points">
                <li><Check size={15} aria-hidden /><span>All features included for every shop</span></li>
                <li><Check size={15} aria-hidden /><span>Unlimited customer uploads and prints</span></li>
                <li><Check size={15} aria-hidden /><span>No customer accounts or app installs</span></li>
              </ul>
              <Link to="/download" className="mk-btn mk-btn-primary mk-btn-block">Get PrintHub free</Link>
            </div>
            <div className="mk-faq">
              <h2>Questions, answered</h2>
              <p className="mk-faq-note">
                PrintHub is free for print and Xerox shops, supported transparently by a small, non-intrusive ad
                on the customer waiting screen once the shop network grows.
              </p>
              {FAQ.map(([q, a]) => (
                <details key={q} className="mk-faq-item">
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="mk-section" aria-labelledby="home-cta">
          <div className="mk-container">
            <div className="mk-cta">
              <div>
                <h2 id="home-cta">Put your permanent QR on the counter</h2>
                <p>Install PrintHub on the shop PC, print your QR once, and start receiving files.</p>
              </div>
              <div className="mk-actions">
                <Link to="/download" className="mk-btn mk-btn-light">Download PrintHub free</Link>
                <Link to="/contact" className="mk-btn mk-btn-outline-light">Contact us</Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
