import { Download, UserPlus, Menu, QrCode, Upload, Printer, TicketCheck, ShieldCheck, Droplets, FilePenLine, Monitor, Store, KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import {
  apiConfigured, createPairingCode, listDevices, login, register, revokeDevice,
  signOutLocal, storedProfile, type DeviceInfo, type Profile,
} from "./lib/api";

type View = "home" | "login" | "register" | "dashboard" | "downloads";

const FEATURES = [
  [QrCode, "QR file transfer", "Customer scans the shop QR, uploads from their phone browser over shop Wi-Fi. No app, no account, no cloud upload."],
  [ShieldCheck, "Documents stay local", "Files, editing, billing and reports live on the shop computer. The server only holds accounts and linked devices."],
  [Droplets, "Smart Ink Saver (optional)", "Lightens heavy backgrounds and fills while protecting text, QR codes and signatures. Off by default; savings shown are illustrative estimates until verified on your printer."],
  [FilePenLine, "Document editor", "Rotate, merge, extract and delete pages, image-to-PDF, passport and ID layouts — originals always unchanged."],
  [Monitor, "Multiple computers, one account", "Link shop PC, office PC and laptop to one profile with a pairing code, like WhatsApp linked devices. Revoke any device anytime."],
  [Store, "Internet-shop tools", "Photocopy, scan-to-PDF, lamination, binding, DTP and browsing timer. Pricing and billing are optional and off by default."],
] as const;

const STEPS = [
  [QrCode, "1. Scan", "Customer scans the QR code at your counter."],
  [Upload, "2. Upload", "They send the file from their phone over your shop Wi-Fi."],
  [Printer, "3. Print", "You approve and print on your existing printer."],
  [TicketCheck, "4. Collect", "Customer collects with their token. Files auto-delete."],
] as const;

const FAQS = [
  ["Is PrintHub really free?", "Yes. The desktop app is free with all features. There is no subscription and no per-order commission."],
  ["Do customer documents go to the cloud?", "No. Documents transfer over your shop Wi-Fi and stay on your computer. The server stores only your account and linked-device details."],
  ["Which printers work?", "Printers already installed on Windows or macOS. PrintHub sends jobs through the operating system print spooler — no new hardware."],
  ["Does the ink saver guarantee savings?", "No guarantee is claimed. It reduces unnecessary background and fill coverage while protecting text; actual savings depend on printer, driver and paper, so verify with a test print. It is optional and off by default."],
  ["Can I use multiple computers?", "Yes. Sign in with the same account on each computer, or link a new one with a pairing code from My Devices. You can also link multiple Google/email accounts to one profile."],
  ["Does the customer need internet or an account?", "No account. Their phone must be on the same shop Wi-Fi as the computer for QR upload."],
];

function SiteNav({
  profile, go, onSignOut,
}: {
  profile: Profile | null;
  go: (v: View) => void;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const nav = (v: View) => { setOpen(false); go(v); };
  const signedOut = (
    <>
      <button type="button" onClick={() => nav("login")}>Login</button>
      <button type="button" className="btn" onClick={() => nav("register")}><UserPlus size={18} aria-hidden /> Create free account</button>
    </>
  );
  const signedIn = (
    <>
      <button type="button" onClick={() => nav("dashboard")}>Dashboard</button>
      <button type="button" className="btn ghost" onClick={() => { setOpen(false); onSignOut(); }}>Sign out</button>
    </>
  );
  return (
    <>
      <header className="nav">
        <button type="button" className="brand" onClick={() => nav("home")}><img className="brand-mark" src="/printhub.svg" alt="" width="36" height="36" />PrintHub</button>
        <nav className="nav-links" aria-label="Main">
          <button type="button" onClick={() => nav("home")}>Home</button>
          <button type="button" onClick={() => nav("downloads")}>Downloads</button>
          {profile ? signedIn : signedOut}
        </nav>
        <button type="button" className="menu-btn" aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen((o) => !o)}>
          <Menu size={18} aria-hidden /> Menu
        </button>
      </header>
      <div className={"mobile-drawer" + (open ? " open" : "")} id="mobile-menu">
        <button type="button" className="dismiss-layer" aria-label="Dismiss" onClick={() => setOpen(false)} />
        <div className="drawer-panel" role="dialog" aria-label="Menu">
          <button type="button" onClick={() => nav("home")}>Home</button>
          <button type="button" onClick={() => nav("downloads")}>Downloads</button>
          {profile ? (
            <>
              <button type="button" onClick={() => nav("dashboard")}>Dashboard</button>
              <button type="button" className="btn ghost" onClick={() => { setOpen(false); onSignOut(); }}>Sign out</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => nav("login")}>Login</button>
              <button type="button" className="btn" onClick={() => nav("register")}>Create account</button>
            </>
          )}
        </div>
      </div>
    </>
  );
}

export default function App() {
  const [view, setView] = useState<View>(() => (storedProfile() ? "dashboard" : "home"));
  const [profile, setProfile] = useState<Profile | null>(storedProfile());
  const go = (v: View) => { setView(v); window.scrollTo(0, 0); };
  const signOut = () => { signOutLocal(); setProfile(null); go("home"); };

  return (
    <div className="page">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SiteNav profile={profile} go={go} onSignOut={signOut} />

      <div id="main-content">
      {view === "home" && <Home go={go} signedIn={Boolean(profile)} />}
      {(view === "login" || view === "register") && (
        <Auth mode={view} go={go} onDone={(p) => { setProfile(p); go("dashboard"); }} />
      )}
      {view === "dashboard" && profile && <Dashboard profile={profile} go={go} />}
      {view === "dashboard" && !profile && <Auth mode="login" go={go} onDone={(p) => { setProfile(p); go("dashboard"); }} />}
      {view === "downloads" && <Downloads />}
      </div>

      <footer className="footer">
        <span>PrintHub — free local-first printing for Xerox, printing and internet shops.</span>
        <span>Documents stay on your computer.</span>
      </footer>
    </div>
  );
}

function Home({ go, signedIn }: { go: (v: View) => void; signedIn: boolean }) {
  return (
    <main>
      <section className="hero">
        <p className="eyebrow">Free desktop app for printing shops</p>
        <h1>Scan. Upload. <span>Print.</span> Collect.</h1>
        <p className="lead">
          Customers send documents from their phone by QR over your shop Wi-Fi.
          You edit, print and bill from one neat desktop app — documents never
          leave your computer.
        </p>
        <div className="row">
          <button type="button" className="btn big" onClick={() => go("downloads")}><Download size={18} aria-hidden /> Download free</button>
          {!signedIn && <button type="button" className="btn ghost big" onClick={() => go("register")}><UserPlus size={18} aria-hidden /> Create free account</button>}
        </div>
        <p className="muted small">Shop PC: Windows &amp; macOS · Customers use phone browser · No subscription</p>
      </section>

      <section className="section">
        <h2>How it works</h2>
        <div className="grid steps">
          {STEPS.map(([Icon, t, d]) => (
            <article className="card" key={t}><Icon className="feature-icon" aria-hidden /><h3>{t}</h3><p>{d}</p></article>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Everything your shop needs</h2>
        <div className="grid">
          {FEATURES.map(([Icon, t, d]) => (
            <article className="card" key={t}><Icon className="feature-icon" aria-hidden /><h3>{t}</h3><p>{d}</p></article>
          ))}
        </div>
      </section>

      <section className="section narrow">
        <h2>Questions</h2>
        {FAQS.map(([q, a]) => (
          <details className="faq" key={q}><summary>{q}</summary><p>{a}</p></details>
        ))}
      </section>
    </main>
  );
}

function Auth({ mode, go, onDone }: { mode: "login" | "register"; go: (v: View) => void; onDone: (p: Profile) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shop, setShop] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setError(""); setBusy(true);
    try {
      onDone(mode === "register" ? await register(email, password, shop) : await login(email, password));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally { setBusy(false); }
  };
  return (
    <main className="section narrow">
      <form className="card form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <h2>{mode === "register" ? "Create free account" : "Login"}</h2>
        <p className="muted small">Sign in here to manage devices. To print at the counter, install and open the <strong>desktop app</strong> with the same login.</p>
        {!apiConfigured && <p className="notice">API URL missing on this site build. On the test server use the hosted site at port <strong>8810</strong>, not a stale local build.</p>}
        {mode === "register" && (
          <label>Shop name<input value={shop} onChange={(e) => setShop(e.target.value)} placeholder="e.g. Sri Sai Xerox" /></label>
        )}
        <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <label>Password<input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "register" ? "new-password" : "current-password"} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="btn big" disabled={busy}>{busy ? "Please wait…" : mode === "register" ? "Create account" : "Login"}</button>
        <p className="muted small">
          {mode === "register" ? "Already have an account? " : "New to PrintHub? "}
          <button type="button" className="link" onClick={() => go(mode === "register" ? "login" : "register")}>
            {mode === "register" ? "Login" : "Create free account"}
          </button>
        </p>
      </form>
    </main>
  );
}

function Dashboard({ profile, go }: { profile: Profile; go: (v: View) => void }) {
  const [devices, setDevices] = useState<DeviceInfo[] | null>(null);
  const [error, setError] = useState("");
  const [pairing, setPairing] = useState<{ code: string; qr_payload: string; expires_in_minutes: number } | null>(null);
  const load = () => listDevices().then(setDevices).catch((e) => setError(e instanceof Error ? e.message : "Could not load devices."));
  useEffect(() => { void load(); }, []);
  return (
    <main className="section">
      <article className="card notice-app">
        <h2 className="notice-app-title">This page is your online account — not the shop counter</h2>
        <p>
          Printing, QR receive, queue, and customer files run in the <strong>PrintHub desktop app</strong> on your shop PC.
          Use the same email and password there to sign in.
        </p>
        <div className="row">
          <button type="button" className="btn ghost" onClick={() => go("downloads")}><Download size={18} aria-hidden /> Get the desktop app</button>
        </div>
      </article>
      <h2>{profile.shop_name || profile.display_name || "My account"}</h2>
      <p className="muted">Linked computers and pairing codes — for the desktop app on each shop PC.</p>
      <div className="grid two">
        <article className="card">
          <h3>Linked accounts</h3>
          {profile.identities.length === 0 && <p className="muted">No linked accounts shown.</p>}
          {profile.identities.map((i) => (
            <p key={i.provider + i.email}><strong>{i.provider}</strong> · {i.email}</p>
          ))}
          <p className="muted small">Link another Google/email account from the desktop app; any linked account signs into this same profile.</p>
        </article>
        <article className="card">
          <h3>Link a new computer</h3>
          <p className="muted">Install PrintHub on the new computer, choose “Pair with code”, and enter this code.</p>
          {pairing ? (
            <p className="code">{pairing.code}<span className="muted small"> valid {pairing.expires_in_minutes} minutes, single use</span></p>
          ) : (
            <button type="button" className="btn" onClick={() => createPairingCode().then(setPairing).catch((e) => setError(e.message))}><KeyRound size={18} aria-hidden /> Create pairing code</button>
          )}
        </article>
      </div>

      <h3 className="mt">My Devices</h3>
      {error && <p className="error" role="alert">{error}</p>}
      {devices === null && !error && <p className="muted">Loading devices…</p>}
      {devices?.length === 0 && <p className="muted">No computers linked yet. Install the desktop app and sign in, or use a pairing code.</p>}
      <div className="grid">
        {devices?.map((d) => (
          <article className="card device-card" key={d.id}>
            <h4>{d.name} <span className={d.online ? "badge on" : "badge"}>{d.online ? "Online" : "Offline"}</span></h4>
            <p className="muted small">{d.platform}{d.last_seen_at ? ` · last seen ${new Date(d.last_seen_at).toLocaleString()}` : ""}</p>
            <p className="small">{d.printers.length ? d.printers.map((p) => p.name ?? "Printer").join(", ") : "No printers reported"}</p>
            {!d.revoked && (
              <button type="button" className="btn ghost" onClick={() => revokeDevice(d.id).then(load).catch((e) => setError(e.message))}>
                Disconnect device
              </button>
            )}
          </article>
        ))}
      </div>
    </main>
  );
}

function Downloads() {
  return (
    <main className="section narrow">
      <h2>Download PrintHub — free</h2>
      <p className="muted">
        Installers are built from the GitHub repository (Actions → “Build Desktop”),
        then published as release downloads. Until the first signed release, build
        from source using the steps in the repository README.
      </p>
      <div className="grid two">
        <article className="card">
          <h3>Windows (shop PC)</h3>
          <p>Windows 10/11 · MSI or EXE · connects to your installed printers.</p>
          <a className="btn" href="https://github.com/mani1028/printhub/releases" target="_blank" rel="noreferrer"><Download size={18} aria-hidden /> Windows downloads</a>
        </article>
        <article className="card">
          <h3>macOS (shop PC)</h3>
          <p>Apple Silicon and Intel · DMG installer · CUPS printers.</p>
          <a className="btn" href="https://github.com/mani1028/printhub/releases" target="_blank" rel="noreferrer"><Download size={18} aria-hidden /> macOS downloads</a>
        </article>
      </div>
      <article className="card mt">
        <h3>Android &amp; iPhone (customers)</h3>
        <p className="muted">No app to install. Customers scan your shop QR and upload in Chrome/Safari on the same Wi‑Fi. Printing and editing run only on the shop computer app.</p>
      </article>
      <article className="card mt">
        <h3>After installing</h3>
        <ol>
          <li>Create your free account or sign in.</li>
          <li>Enter shop details; printers are detected automatically.</li>
          <li>Print the shop QR code and keep it at the counter.</li>
          <li>Customers scan, upload over shop Wi-Fi, and collect with their token.</li>
        </ol>
      </article>
    </main>
  );
}
