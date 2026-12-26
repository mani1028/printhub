import { ArrowRight, Check } from "lucide-react";
import { Link } from "../Link";
import { FEATURE_GROUPS } from "../content";

export function Features() {
  return (
    <main className="mk">
      <section className="mk-page-hero">
        <div className="mk-container">
          <p className="mk-eyebrow"><span aria-hidden /> Features</p>
          <h1>Every tool your print counter needs</h1>
          <p className="mk-lead">
            A permanent QR for customer uploads, Smart Ink Saver, ID card and passport photo sheets,
            a live token queue display, UPI billing, Khata and shift closing, and all-day reliability. 100% free, with customer files kept on your shop computer.
          </p>
          <div className="mk-actions mk-center-actions">
            <Link to="/download" className="mk-btn mk-btn-primary">Download free <ArrowRight size={17} aria-hidden /></Link>
            <Link to="/how-it-works" className="mk-btn mk-btn-secondary">How it works</Link>
          </div>
        </div>
      </section>

      <section className="mk-section mk-section-tight">
        <div className="mk-container">
          <nav className="mk-jump" aria-label="Feature sections">
            {FEATURE_GROUPS.map(({ id, nav }) => (
              <a key={id} href={`#feature-${id}`}>{nav}</a>
            ))}
          </nav>
          <div className="mk-feature-list">
            {FEATURE_GROUPS.map(({ id, icon: Icon, title, summary, points, isNew }, i) => (
              <article className="mk-feature-row" key={id} id={`feature-${id}`}>
                <div className="mk-feature-copy">
                  <span className="mk-icon mk-icon-lg"><Icon size={22} aria-hidden /></span>
                  <p className="mk-kicker mk-kicker-row"><span>{String(i + 1).padStart(2, "0")}</span>{isNew && <span className="mk-new">New</span>}</p>
                  <h2>{title}</h2>
                  <p>{summary}</p>
                </div>
                <ul className="mk-points mk-points-boxed">
                  {points.map((p) => (
                    <li key={p}><Check size={16} aria-hidden /><span>{p}</span></li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section mk-section-tight">
        <div className="mk-container">
          <div className="mk-cta">
            <div>
              <h2>Ready to put the QR on the counter?</h2>
              <p>Install the desktop app, sign up inside it, and print your shop QR. Free forever.</p>
            </div>
            <div className="mk-actions">
              <Link to="/download" className="mk-btn mk-btn-light">Download PrintHub free</Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
