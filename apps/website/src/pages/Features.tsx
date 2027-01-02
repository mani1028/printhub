import { Fragment, useEffect, useState } from "react";
import { AdSlot } from "../components/AdSlot";
import type { AppRemoteConfig } from "../lib/api";
import { ArrowRight, Check } from "lucide-react";
import { Link } from "../Link";
import { FEATURE_CHAPTERS, FEATURE_GROUPS } from "../content";

const BY_ID = new Map(FEATURE_GROUPS.map((g) => [g.id, g]));

export function Features({ config }: { config?: AppRemoteConfig }) {
  const [active, setActive] = useState(FEATURE_CHAPTERS[0].id);

  useEffect(() => {
    const sections = FEATURE_CHAPTERS
      .map((c) => document.getElementById(c.id))
      .filter((el): el is HTMLElement => el !== null);
    if (!sections.length || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-30% 0px -60% 0px", threshold: 0 },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, []);

  // On narrow screens the tab strip scrolls horizontally: keep the active chapter tab in view.
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>(".mk-chapter-bar");
    const tab = bar?.querySelector<HTMLElement>(`a[href="#${active}"]`);
    if (!bar || !tab || bar.scrollWidth <= bar.clientWidth) return;
    const left = tab.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    bar.scrollTo({ left: Math.max(0, left), behavior: reduce ? "auto" : "smooth" });
  }, [active]);


  return (
    <main className="mk">
      <section className="mk-page-hero mk-feat-hero">
        <div className="mk-container">
          <p className="mk-eyebrow"><span aria-hidden /> Features</p>
          <h1>Every tool your print counter needs</h1>
          <p className="mk-lead">
            {FEATURE_GROUPS.length} feature areas, from a permanent customer QR to document templates, GST invoices, owner reports, and all-day reliability.
            100% free, with customer files kept on your shop computer.
          </p>
          <div className="mk-actions mk-center-actions">
            <Link to="/download" className="mk-btn mk-btn-primary">Download free <ArrowRight size={17} aria-hidden /></Link>
            <Link to="/how-it-works" className="mk-btn mk-btn-secondary">How it works</Link>
          </div>
        </div>
      </section>

      <div className="mk-chapter-bar-wrap">
        <nav className="mk-container mk-chapter-bar" aria-label="Feature chapters">
          {FEATURE_CHAPTERS.map((c, i) => (
            <a
              key={c.id}
              href={`#${c.id}`}
              className={active === c.id ? "is-active" : undefined}
              aria-current={active === c.id ? "true" : undefined}
            >
              <span className="mk-chapter-num" aria-hidden>{i + 1}</span>
              <span>{c.nav}</span>
            </a>
          ))}
        </nav>
      </div>

      <div className="mk-chapters">
        {FEATURE_CHAPTERS.map((chapter, ci) => {
          const groups = chapter.groups.map((id) => BY_ID.get(id)).filter((g) => g !== undefined);
          const odd = groups.length % 2 === 1;
          return (
            <Fragment key={chapter.id}>
            <section
              id={chapter.id}
              className={`mk-chapter${ci % 2 === 1 ? " is-soft" : ""}`}
              aria-labelledby={`${chapter.id}-title`}
            >
              <div className="mk-container">
                <header className="mk-chapter-head">
                  <p className="mk-kicker">Chapter {ci + 1} of {FEATURE_CHAPTERS.length}</p>
                  <h2 id={`${chapter.id}-title`}>{chapter.title}</h2>
                  <p>{chapter.lead}</p>
                </header>
                {chapter.id === "chapter-templates" && (
                  <p className="mk-center mk-chapter-link">
                    <Link to="/templates" className="mk-textlink">Browse free document templates <ArrowRight size={15} aria-hidden /></Link>
                  </p>
                )}
                <div className="mk-fgrid">
                  {groups.map(({ id, icon: Icon, title, summary, points, isNew }, gi) => {
                    const wide = odd && gi === groups.length - 1;
                    return (
                      <article className={`mk-fcard${wide ? " is-wide" : ""}`} key={id} id={`feature-${id}`}>
                        <div className="mk-fcard-main">
                          <div className="mk-fcard-top">
                            <span className="mk-icon mk-fcard-icon"><Icon size={21} aria-hidden /></span>
                            {isNew && <span className="mk-new">New</span>}
                          </div>
                          <h3>{title}</h3>
                          <p>{summary}</p>
                        </div>
                        <ul className="mk-points mk-fcard-points">
                          {points.map((pt) => (
                            <li key={pt}><Check size={15} strokeWidth={2.5} aria-hidden /><span>{pt}</span></li>
                          ))}
                        </ul>
                      </article>
                    );
                  })}
                </div>
              </div>
            </section>
            {ci === 1 && config && <AdSlot slot="website_midpage" config={config} className="web-ad-midpage" />}
            </Fragment>
          );
        })}
      </div>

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
