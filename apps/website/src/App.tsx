import { Menu } from "lucide-react";
import { useEffect, useState } from "react";
import { TITLES } from "./content";
import { Link } from "./Link";
import { signOutLocal, storedProfile, type Profile } from "./lib/api";
import { Auth } from "./pages/Auth";
import { Contact } from "./pages/Contact";
import { Dashboard } from "./pages/Dashboard";
import { DownloadPage } from "./pages/Download";
import { Features } from "./pages/Features";
import { Home } from "./pages/Home";
import { HowItWorks } from "./pages/HowItWorks";
import { Privacy, Terms } from "./pages/Legal";
import { NotFound } from "./pages/NotFound";
import { navigate, usePath } from "./route";

const NAV = [
  ["/", "Home"],
  ["/features", "Features"],
  ["/how-it-works", "How it works"],
  ["/download", "Download"],
  ["/contact", "Contact"],
] as const;

function SiteNav({
  profile, path, onSignOut,
}: {
  profile: Profile | null;
  path: string;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const close = () => setOpen(false);
  const links = (
    <>
      {NAV.map(([to, label]) => (
        <Link
          key={to}
          to={to}
          className={path === to ? "hero-nav-home is-active" : undefined}
          aria-current={path === to ? "page" : undefined}
          onClick={close}
        >
          {label}
        </Link>
      ))}
    </>
  );
  const merged = path === "/" && !scrolled;
  return (
    <>
      <header className={`nav hero-nav${merged ? " is-merged" : " is-solid"}`}>
        <Link to="/" className="brand" onClick={close}>
          <span className="hero-nav-mark"><img className="brand-mark" src="/printhub.svg" alt="" width="32" height="32" /></span>
          PrintHub
        </Link>
        <nav className="nav-links hero-nav-links" aria-label="Main">{links}</nav>
        <div className="hero-nav-actions">
          {profile ? (
            <>
              <Link to="/dashboard" className="hero-nav-signin" onClick={close}>Dashboard</Link>
              <button type="button" className="hero-nav-cta" onClick={() => { close(); onSignOut(); }}>Sign out</button>
            </>
          ) : (
            <>
              <Link to="/login" className="hero-nav-signin" onClick={close}>Sign in</Link>
              <Link to="/register" className="hero-nav-cta" onClick={close}>Get started →</Link>
            </>
          )}
        </div>
        <button type="button" className="menu-btn" aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen((o) => !o)}>
          <Menu size={18} aria-hidden /> Menu
        </button>
      </header>
      <div className={`mobile-drawer${open ? " open" : ""}`} id="mobile-menu">
        <button type="button" className="dismiss-layer" aria-label="Dismiss" onClick={close} />
        <div className="drawer-panel" role="dialog" aria-label="Menu">
          {links}
          {profile ? (
            <>
              <Link to="/dashboard" onClick={close}>Dashboard</Link>
              <button type="button" className="btn ghost" onClick={() => { close(); onSignOut(); }}>Sign out</button>
            </>
          ) : (
            <>
              <Link to="/login" onClick={close}>Sign in</Link>
              <Link to="/register" className="btn" onClick={close}>Get started →</Link>
            </>
          )}
        </div>
      </div>
    </>
  );
}

function Page({ path, profile, onAuth }: { path: string; profile: Profile | null; onAuth: (p: Profile) => void }) {
  if (path === "/") return <Home />;
  if (path === "/features") return <Features />;
  if (path === "/how-it-works") return <HowItWorks />;
  if (path === "/download") return <DownloadPage />;
  if (path === "/contact") return <Contact />;
  if (path === "/login") return <Auth mode="login" onDone={onAuth} />;
  if (path === "/register") return <Auth mode="register" onDone={onAuth} />;
  if (path === "/privacy") return <Privacy />;
  if (path === "/terms") return <Terms />;
  if (path === "/dashboard") {
    if (profile) return <Dashboard profile={profile} />;
    return <Auth mode="login" onDone={onAuth} />;
  }
  return <NotFound />;
}

export default function App() {
  const path = usePath();
  const [profile, setProfile] = useState<Profile | null>(storedProfile());
  const signOut = () => { signOutLocal(); setProfile(null); navigate("/"); };
  const onAuth = (p: Profile) => { setProfile(p); navigate("/dashboard"); };

  useEffect(() => {
    document.title = TITLES[path] ?? "Page not found — PrintHub";
  }, [path]);

  useEffect(() => {
    if (path === "/dashboard" && !profile) navigate("/login", true);
  }, [path, profile]);

  return (
    <div className={path === "/" ? "page is-home" : "page"}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteNav profile={profile} path={path} onSignOut={signOut} />
      <div id="main-content">
        <Page path={path} profile={profile} onAuth={onAuth} />
      </div>
      <footer className="site-footer">
        <div className="footer-main">
          <div className="footer-intro">
            <Link to="/" className="footer-brand">
              <span className="hero-nav-mark"><img className="brand-mark" src="/printhub.svg" alt="" width="32" height="32" /></span>
              PrintHub
            </Link>
            <p>Free local-first printing for Xerox, printing, and internet shops. Documents stay on your computer.</p>
            <Link to="/download" className="btn">Download free</Link>
          </div>
          <nav className="footer-grid" aria-label="Footer">
            <div>
              <p className="footer-label">Product</p>
              <Link to="/features">Features</Link>
              <Link to="/how-it-works">How it works</Link>
              <Link to="/download">Download</Link>
            </div>
            <div>
              <p className="footer-label">Account</p>
              <Link to="/login">Sign in</Link>
              <Link to="/register">Create account</Link>
              <Link to="/contact">Contact</Link>
            </div>
            <div>
              <p className="footer-label">Legal</p>
              <Link to="/privacy">Privacy</Link>
              <Link to="/terms">Terms</Link>
              <a href="https://github.com/mani1028/printhub" target="_blank" rel="noreferrer">GitHub</a>
            </div>
          </nav>
        </div>
        <div className="footer-base">
          <p>Files stay on the shop computer.</p>
          <p>Same shop Wi-Fi. No customer account.</p>
        </div>
      </footer>
    </div>
  );
}
