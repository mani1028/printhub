import { useEffect } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "../Link";
import { AdSlot } from "../components/AdSlot";
import type { AppRemoteConfig } from "../lib/api";
import { LATEST_RELEASE, PREVIOUS_RELEASES } from "../content";
import { HELP_GUIDES, guideBySlug } from "../helpContent";

function HelpAd({ config }: { config: AppRemoteConfig }) {
  return <AdSlot slot="website_help" config={config} className="help-ad" />;
}

export function WhatsNew({ config }: { config: AppRemoteConfig }) {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ block: "start" });
  }, []);

  const anchor = "v" + LATEST_RELEASE.version;
  return (
    <main className="mk help-page">
      <section className="mk-page-hero">
        <div className="mk-container">
          <p className="mk-eyebrow"><span aria-hidden /> Release notes</p>
          <h1>What&apos;s new in PrintHub</h1>
          <p className="mk-lead">The latest PrintHub release and what it adds for your counter.</p>
        </div>
      </section>
      <section className="mk-section">
        <div className="mk-container help-layout">
          <article className="help-article" id={anchor}>
            <p className="mk-kicker">Latest release</p>
            <h2>PrintHub v{LATEST_RELEASE.version}</h2>
            <p className="help-meta">Released {LATEST_RELEASE.releasedAt}</p>
            <ul className="help-list">
              {LATEST_RELEASE.highlights.map((h) => <li key={h}>{h}</li>)}
            </ul>
            <p className="help-actions">
              <Link to="/download" className="mk-btn mk-btn-primary">Download PrintHub free</Link>
              <Link to="/help/updating" className="mk-textlink">How to update <ArrowRight size={15} aria-hidden /></Link>
            </p>
          </article>
          <HelpAd config={config} />
        </div>
        {PREVIOUS_RELEASES.map((rel) => (
          <div className="mk-container help-layout" key={rel.version}>
            <article className="help-article" id={"v" + rel.version}>
              <p className="mk-kicker">Earlier release</p>
              <h2>PrintHub v{rel.version}</h2>
              <p className="help-meta">Released {rel.releasedAt}</p>
              <ul className="help-list">
                {rel.highlights.map((h) => <li key={h}>{h}</li>)}
              </ul>
            </article>
          </div>
        ))}
      </section>
    </main>
  );
}

export function HelpIndex({ config }: { config: AppRemoteConfig }) {
  const groups = [...new Set(HELP_GUIDES.map((g) => g.group))];
  return (
    <main className="mk help-page">
      <section className="mk-page-hero">
        <div className="mk-container">
          <p className="mk-eyebrow"><span aria-hidden /> Help Center</p>
          <h1>PrintHub Help Center</h1>
          <p className="mk-lead">Step-by-step guides for setting up and running PrintHub at your counter.</p>
        </div>
      </section>
      <section className="mk-section">
        <div className="mk-container">
          {groups.map((group) => (
            <div className="help-group" key={group}>
              <h2>{group}</h2>
              <div className="help-grid">
                {HELP_GUIDES.filter((g) => g.group === group).map((g) => (
                  <Link key={g.slug} to={"/help/" + g.slug} className="help-card">
                    <h3>{g.title}</h3>
                    <p>{g.summary}</p>
                    <span className="mk-textlink">Read guide <ArrowRight size={15} aria-hidden /></span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
          <HelpAd config={config} />
          <p className="help-contact">Still stuck? <Link to="/contact" className="mk-textlink">Contact us</Link></p>
        </div>
      </section>
    </main>
  );
}

export function HelpGuidePage({ slug, config }: { slug: string; config: AppRemoteConfig }) {
  const guide = guideBySlug(slug);
  if (!guide) {
    return (
      <main className="mk help-page">
        <section className="mk-section">
          <div className="mk-container">
            <h1>Guide not found</h1>
            <p><Link to="/help" className="mk-textlink">Back to the Help Center</Link></p>
          </div>
        </section>
      </main>
    );
  }
  const others = HELP_GUIDES.filter((g) => g.slug !== guide.slug).slice(0, 4);
  return (
    <main className="mk help-page">
      <section className="mk-page-hero">
        <div className="mk-container">
          <p className="mk-eyebrow"><span aria-hidden /> <Link to="/help">Help Center</Link></p>
          <h1>{guide.title}</h1>
          <p className="mk-lead">{guide.summary}</p>
        </div>
      </section>
      <section className="mk-section">
        <div className="mk-container help-layout">
          <article className="help-article">
            <ol className="help-steps">
              {guide.steps.map((s, i) => (
                <li key={s.title}>
                  <span className="help-step-num" aria-hidden>{i + 1}</span>
                  <div>
                    <h2>{s.title}</h2>
                    <p>{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            {guide.tips && guide.tips.length > 0 && (
              <div className="help-tips">
                <h2>Good to know</h2>
                <ul>{guide.tips.map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
            )}
          </article>
          <HelpAd config={config} />
          <nav className="help-more" aria-label="More guides">
            <h2>More guides</h2>
            <ul>
              {others.map((g) => <li key={g.slug}><Link to={"/help/" + g.slug}>{g.title}</Link></li>)}
            </ul>
            <Link to="/help" className="mk-textlink">All guides <ArrowRight size={15} aria-hidden /></Link>
          </nav>
        </div>
      </section>
    </main>
  );
}
