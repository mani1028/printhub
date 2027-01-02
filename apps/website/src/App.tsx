import { Menu, X } from "lucide-react";
import { Suspense, lazy, useEffect, useState } from "react";
import { META_DESCRIPTIONS, TITLES } from "./content";
import { Link } from "./Link";
import { AdSlot } from "./components/AdSlot";
import {
  apiConfigured,
  DEFAULT_APP_CONFIG,
  fetchAppConfig,
  forgotPassword,
  resetPassword,
  type AppRemoteConfig,
} from "./lib/api";
import { Contact } from "./pages/Contact";
import { DownloadPage } from "./pages/Download";
import { Features } from "./pages/Features";
import { HelpGuidePage, HelpIndex, WhatsNew } from "./pages/Help";
import { Home } from "./pages/Home";
import { HowItWorks } from "./pages/HowItWorks";
import { Privacy, Terms } from "./pages/Legal";
import { NotFound } from "./pages/NotFound";

// Free document templates load only when a /templates page is opened.
const TemplatesIndex = lazy(() => import("./pages/Templates").then((m) => ({ default: m.TemplatesIndex })));
const TemplateDetail = lazy(() => import("./pages/Templates").then((m) => ({ default: m.TemplateDetail })));
const ShopPage = lazy(() => import("./pages/ShopPage").then((m) => ({ default: m.ShopPage })));
import { usePath } from "./route";

const NAV = [
  ["/", "Home"],
  ["/features", "Features"],
  ["/how-it-works", "How it works"],
  ["/templates", "Templates"],
  ["/download", "Download"],
  ["/contact", "Contact"],
] as const;

function SiteNav({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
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
          <Link to="/download" className="hero-nav-cta" onClick={close}>Download free →</Link>
        </div>
        <button
          type="button"
          className="menu-btn"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />}
          <span>{open ? "Close" : "Menu"}</span>
        </button>
      </header>
      <div className={`mobile-drawer${open ? " open" : ""}`} id="mobile-menu">
        <button type="button" className="dismiss-layer" aria-label="Dismiss" onClick={close} />
        <div className="drawer-panel" role="dialog" aria-label="Menu">
          <div className="drawer-head">
            <span className="drawer-title">Menu</span>
            <button type="button" className="drawer-close" aria-label="Close menu" onClick={close}>
              <X size={20} aria-hidden />
            </button>
          </div>
          {links}
          <Link to="/download" className="btn" onClick={close}>Download Print Hub Free →</Link>
        </div>
      </div>
    </>
  );
}

function DesktopAppRedirectCard() {
  return (
    <main className="section narrow auth-page">
      <div className="card" style={{ padding: 28, textAlign: "center" }}>
        <h1 style={{ marginTop: 0 }}>Use the Print Hub desktop app</h1>
        <p className="muted">
          Sign in, create your shop account, and manage your printers and QR counter directly inside the Print Hub desktop app — no browser portal needed.
        </p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", marginTop: 20 }}>
          <Link to="/download" className="btn big">Download Print Hub Free</Link>
          <Link to="/reset-password" className="btn ghost">Reset password</Link>
        </div>
      </div>
    </main>
  );
}

function ResetPasswordPage() {
  const [step, setStep] = useState<"request" | "confirm">("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("token") || params.get("reset_token");
    if (t) {
      setToken(t);
      setStep("confirm");
    }
  }, []);

  const submit = async () => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (step === "request") {
        const res = await forgotPassword(email);
        setNotice(res.message || "If an account exists for that email, a reset code has been sent.");
        if (res.dev_reset_token) setToken(res.dev_reset_token);
        setStep("confirm");
      } else {
        const res = await resetPassword(token, newPassword);
        setNotice(res.message || "Password updated. Open the Print Hub desktop app and sign in with your new password.");
        setToken("");
        setNewPassword("");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="section narrow auth-page">
      <form className="card form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <h1>{step === "request" ? "Reset password" : "Choose a new password"}</h1>
        <p className="muted small">
          {step === "request"
            ? "Enter your shop account email to receive a single-use password reset code."
            : "Paste the reset code from your email and choose a new password (8+ characters with a letter and a number or symbol)."}
        </p>
        {!apiConfigured && <p className="notice">Account server is not configured on this build.</p>}
        {step === "request" ? (
          <label>
            Email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </label>
        ) : (
          <>
            <label>
              Reset code
              <input required value={token} onChange={(e) => setToken(e.target.value)} autoComplete="one-time-code" />
            </label>
            <label>
              New password
              <input type="password" required minLength={8} maxLength={128} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
            </label>
          </>
        )}
        {notice && <p className="notice" role="status">{notice}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="btn big" disabled={busy}>
          {busy ? "Please wait…" : step === "request" ? "Send reset code" : "Update password"}
        </button>
        <p className="muted small">
          {step === "request" ? (
            <button type="button" className="link" onClick={() => { setError(""); setStep("confirm"); }}>
              Already have a reset code?
            </button>
          ) : (
            <button type="button" className="link" onClick={() => { setError(""); setStep("request"); }}>
              Request a new reset code
            </button>
          )}
          {" · "}
          <Link to="/download" className="link">Download desktop app</Link>
        </p>
      </form>
    </main>
  );
}

function Page({ path, appConfig }: { path: string; appConfig: AppRemoteConfig }) {
  if (path === "/") return <Home config={appConfig} />;
  if (path === "/features") return <Features config={appConfig} />;
  if (path === "/how-it-works") return <HowItWorks />;
  if (path === "/download") return <DownloadPage config={appConfig} />;
  if (path === "/whats-new") return <WhatsNew config={appConfig} />;
  if (path === "/help") return <HelpIndex config={appConfig} />;
  if (path.startsWith("/help/")) return <HelpGuidePage slug={path.slice("/help/".length)} config={appConfig} />;
  if (path === "/templates") return <Suspense fallback={null}><TemplatesIndex /></Suspense>;
  if (path.startsWith("/templates/")) return <Suspense fallback={null}><TemplateDetail slug={path.slice("/templates/".length)} /></Suspense>;
  if (path.startsWith("/s/")) return <Suspense fallback={null}><ShopPage slug={path.slice("/s/".length)} config={appConfig} /></Suspense>;
  if (path === "/contact") return <Contact />;
  if (path === "/privacy") return <Privacy />;
  if (path === "/terms") return <Terms />;
  if (path === "/reset-password") return <ResetPasswordPage />;
  if (path === "/login" || path === "/register" || path === "/dashboard") {
    return <DesktopAppRedirectCard />;
  }
  return <NotFound />;
}

export default function App() {
  const path = usePath();
  const [appConfig, setAppConfig] = useState<AppRemoteConfig>(DEFAULT_APP_CONFIG);
  useEffect(() => {
    let ok = true;
    // Help Center and What's new are static pages: never call the API from them.
    if (path === "/help" || path.startsWith("/help/") || path === "/whats-new") return;
    // Template pages read the same cached ad config themselves (inside their lazy chunk).
    if (path === "/templates" || path.startsWith("/templates/")) return;
    void fetchAppConfig().then((c) => { if (ok) setAppConfig(c); });
    return () => { ok = false; };
  }, [path]);

  useEffect(() => {
    if (path === "/reset-password") {
      document.title = "Reset password — PrintHub";
    } else if (path === "/login" || path === "/register" || path === "/dashboard") {
      document.title = "Download desktop app — PrintHub";
    } else if (path.startsWith("/help/")) {
      document.title = "Help guide — PrintHub";
    } else if (path.startsWith("/s/")) {
      return;
    } else if (path === "/templates" || path.startsWith("/templates/")) {
      // Title and meta description are set by the template page itself.
      return;
    } else {
      document.title = TITLES[path] ?? "Page not found — PrintHub";
    }
    const desc = path.startsWith("/help/") ? META_DESCRIPTIONS["/help"] : (META_DESCRIPTIONS[path] ?? META_DESCRIPTIONS["/"]);
    const metaDesc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (metaDesc) metaDesc.content = desc;
  }, [path]);

  return (
    <div className={path === "/" ? "page is-home" : "page"}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteNav path={path} />
      <div id="main-content">
        <Page path={path} appConfig={appConfig} />
      </div>
      <AdSlot slot="website_pages" config={appConfig} />
      <footer className="site-footer">
        <div className="footer-main">
          <div className="footer-intro">
            <Link to="/" className="footer-brand">
              <span className="hero-nav-mark"><img className="brand-mark" src="/printhub.svg" alt="" width="32" height="32" /></span>
              PrintHub
            </Link>
            <p>Free local-first printing for Xerox, printing, and internet shops. Documents stay on your computer.</p>
            <Link to="/download" className="btn">Download Print Hub Free</Link>
          </div>
          <nav className="footer-grid" aria-label="Footer">
            <div>
              <p className="footer-label">Product</p>
              <Link to="/features">Features</Link>
              <Link to="/how-it-works">How it works</Link>
              <Link to="/download">Download</Link>
            </div>
            <div>
              <p className="footer-label">Support</p>
              <Link to="/contact">Contact</Link>
              <Link to="/help">Help Center</Link>
              <Link to="/whats-new">What&apos;s new</Link>
              <Link to="/templates">Templates</Link>
              <Link to="/reset-password">Reset password</Link>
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
          <p>Download the app and sign up inside the app. No customer account.</p>
        </div>
      </footer>
    </div>
  );
}
