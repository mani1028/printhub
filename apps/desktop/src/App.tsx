import { House, ListOrdered, Files, ArrowLeftRight, Scissors, Droplets, Printer, Settings as SettingsIcon, Store, QrCode, Upload, CircleCheck, Plus, Minus, ArrowRight, RotateCw, MessageSquarePlus, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import {
  type DocItem, type Job, type JobStatus, type PrintOptions, type Settings,
  defaultOptions, defaultSettings, fmtSize, newToken, nextRequestNo, quote, sha256, uid,
} from "./lib/types";
import * as pdf from "./lib/pdfTools";
import type { InkMode, InkPreview } from "./lib/inkSaver";
const INK_MODES: { id: InkMode; label: string; hint: string }[] = [
  { id: "standard", label: "Standard", hint: "Original document, no changes (default)" },
  { id: "smart", label: "Smart Saver", hint: "Preserve text, lighten backgrounds & fills" },
  { id: "economy", label: "Economy", hint: "Stronger background/colour/image reduction" },
  { id: "textonly", label: "Text Only", hint: "Remove decorative images — needs your approval" },
  { id: "protected", label: "Protected", hint: "Official / QR / barcode documents, exact original" },
  { id: "custom", label: "Custom", hint: "Adjust optimization strength yourself" },
];
import { apiConfigured, storedProfile, register as apiRegister, login as apiLogin, signOutLocal, deleteAccount, listDevices, createPairingCode, revokeDevice, registerThisDevice, type DeviceInfo } from "./lib/api";
import { inTauri, listPrinters, startServer, stopServer, serverStatus, saveDocument, printFile, type PrinterInfo, type ServerStatus } from "./lib/tauri";
import { Modal } from "./components/Modal";
import { Suggestions } from "./pages/Suggestions";

const LS = { settings: "pb.settings", docs: "pb.docs", jobs: "pb.jobs", auth: "pb.auth", email: "pb.email" };
const load = <T,>(k: string, fb: T): T => { try { const v = localStorage.getItem(k); return v ? { ...fb, ...JSON.parse(v) } : fb; } catch { return fb; } };
const loadArr = <T,>(k: string): T[] => { try { return JSON.parse(localStorage.getItem(k) ?? "[]"); } catch { return []; } };

type Page = "home" | "queue" | "files" | "transfer" | "pdf" | "ink" | "devices" | "settings" | "shop" | "suggestions";
const MAIN_NAV: { id: Page; label: string; icon: LucideIcon }[] = [
  { id: "home", label: "Home", icon: House },
  { id: "queue", label: "Print queue", icon: ListOrdered },
  { id: "files", label: "Files", icon: Files },
  { id: "transfer", label: "Transfer", icon: ArrowLeftRight },
  { id: "pdf", label: "PDF tools", icon: Scissors },
  { id: "ink", label: "Ink saver", icon: Droplets },
  { id: "devices", label: "Devices", icon: Printer },
  { id: "settings", label: "Settings", icon: SettingsIcon },
];
const SHOP_NAV: { id: Page; label: string; icon: LucideIcon } = { id: "shop", label: "Shop mode", icon: Store };
const STATUS: Record<JobStatus, { label: string; cls: string }> = {
  received: { label: "New", cls: "new-job" }, approved: { label: "New", cls: "new-job" },
  printing: { label: "Printing", cls: "blue" }, ready: { label: "Ready", cls: "green" },
  collected: { label: "Completed", cls: "muted" }, failed: { label: "Failed", cls: "red" }, cancelled: { label: "Cancelled", cls: "red" },
};

export default function App() {
  const [authed, setAuthed] = useState(() => localStorage.getItem(LS.auth) === "1");
  const [email, setEmail] = useState(() => localStorage.getItem(LS.email) ?? "");
  const [settings, setSettings] = useState<Settings>(() => load(LS.settings, defaultSettings));
  const [docs, setDocs] = useState<DocItem[]>(() => loadArr(LS.docs));
  const [jobs, setJobs] = useState<Job[]>(() => {
    const raw = loadArr<Partial<Job> & { id: string }>(LS.jobs);
    return raw.map((j, i) => ({ requestNo: j.requestNo ?? 1048 + i, ...j } as Job));
  });
  const [page, setPage] = useState<Page>("home");
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(""), 4500);
    return () => clearTimeout(t);
  }, [msg]);
  useEffect(() => {
    if (!err) return;
    const t = setTimeout(() => setErr(""), 7000);
    return () => clearTimeout(t);
  }, [err]);
  useEffect(() => {
    if (!authed || !settings.shopName) return;
    if (page === "shop" && !settings.shopMode) setPage("settings");
  }, [authed, settings.shopName, settings.shopMode, page]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", settings.darkMode);
  }, [settings.darkMode]);

  const navItems = settings.shopMode
    ? [...MAIN_NAV.slice(0, 7), SHOP_NAV, MAIN_NAV[7]]
    : MAIN_NAV;

  useEffect(() => { localStorage.setItem(LS.settings, JSON.stringify(settings)); }, [settings]);
  useEffect(() => { try { localStorage.setItem(LS.docs, JSON.stringify(docs)); } catch { /* large files: metadata kept in memory */ } }, [docs]);
  useEffect(() => { localStorage.setItem(LS.jobs, JSON.stringify(jobs)); }, [jobs]);
  useEffect(() => { // offline-after-login: stored profile opens the app
    const prof = storedProfile();
    if (prof) { setAuthed(true); setEmail(prof.identities[0]?.email ?? ""); localStorage.setItem(LS.auth, "1"); }
  }, []);

  const flash = (m: string) => { setMsg(m); setErr(""); };
  const fail = (e: unknown) => setErr(e instanceof Error ? e.message : String(e));
  const patch = (p: Partial<Settings>) => setSettings((s) => ({ ...s, ...p }));

  async function addFiles(files: FileList | File[], source: DocItem["source"] = "import") {
    for (const f of [...files]) {
      if (!/(pdf|png|jpe?g)$/i.test(f.name) && !/pdf|image\/(png|jpeg)/.test(f.type)) { fail(`"${f.name}" is not supported. Use PDF, JPG or PNG.`); continue; }
      if (f.size > 25 * 1048576) { fail(`"${f.name}" is over the 25 MB limit.`); continue; }
      const buf = await f.arrayBuffer();
      const hash = await sha256(buf);
      const dataUrl = pdf.bytesToDataUrl(new Uint8Array(buf), f.type || "application/pdf");
      const pages = f.type === "application/pdf" || /\.pdf$/i.test(f.name) ? await pdf.pdfPageCount(dataUrl) : 1;
      let savedPath: string | undefined;
      if (inTauri) { try { savedPath = await saveDocument(f.name, dataUrl.split(",")[1]); } catch { /* keep local copy */ } }
      setDocs((d) => [{ id: uid(), name: f.name, size: f.size, pages, mime: f.type, source, hash, duplicate: d.some((x) => x.hash === hash), dataUrl, savedPath, createdAt: Date.now(), options: { ...defaultOptions } }, ...d]);
    }
    flash("Document added to your local workspace.");
  }
  function addBytes(name: string, bytes: Uint8Array, source: DocItem["source"] = "editor") {
    const dataUrl = pdf.bytesToDataUrl(bytes);
    pdf.pdfPageCount(dataUrl).then(async (pages) => {
      const hash = await sha256(bytes.buffer as ArrayBuffer);
      setDocs((d) => [{ id: uid(), name, size: bytes.length, pages, mime: "application/pdf", source, hash, duplicate: d.some((x) => x.hash === hash), dataUrl, createdAt: Date.now(), options: { ...defaultOptions } }, ...d]);
    });
    pdf.download(dataUrl, name);
  }
  function queueDoc(doc: DocItem, openQueue = false) {
    const job: Job = { id: uid(), requestNo: nextRequestNo(), token: newToken(), title: doc.name, kind: "print", docId: doc.id, status: "received", options: doc.options, pages: doc.pages, amount: quote(settings, doc.pages, doc.options), createdAt: Date.now() };
    setJobs((j) => [job, ...j]);
    flash(`Added to queue · token ${job.token}`);
    if (openQueue) setPage("queue");
  }
  const setJob = (id: string, status: JobStatus) => setJobs((j) => j.map((x) => x.id === id ? { ...x, status } : x));

  const finishAuth = (em: string) => {
    const prof = storedProfile();
    if (prof?.shop_name) patch({ shopName: settings.shopName || prof.shop_name, ownerName: prof.display_name || settings.ownerName });
    setAuthed(true);
    setEmail(em);
    localStorage.setItem(LS.auth, "1");
    localStorage.setItem(LS.email, em);
  };
  if (!authed) return <Auth onDone={finishAuth} patch={patch} />;
  if (!settings.shopName) return <ShopSetup settings={settings} patch={patch} />;

  const ctx = { settings, patch, docs, setDocs, jobs, setJobs, addFiles, addBytes, queueDoc, setJob, flash, fail, setPage, email };
  const queueBadge = jobs.filter((j) => !["collected", "cancelled"].includes(j.status)).length;
  const navMain = navItems.filter((n) => n.id !== "settings");
  const userLabel = settings.ownerName || email.split("@")[0] || "User";

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Main navigation">
        <div className="brand-row"><img className="brand-mark" src="/printhub.svg" alt="" width="36" height="36" /><span>PrintHub</span></div>
        {navMain.map((n) => (
          <button key={n.id} aria-label={n.label} title={n.label} aria-current={page === n.id ? "page" : undefined} type="button" className={"navbtn" + (page === n.id ? " on" : "")} onClick={() => setPage(n.id)}>
            <n.icon size={20} aria-hidden /><span>{n.label}</span>
            {n.id === "queue" && queueBadge > 0 && <span className="nav-badge">{queueBadge}</span>}
          </button>
        ))}
        <div className="sidebar-foot">
          <button type="button" className={"navbtn" + (page === "suggestions" ? " on" : "")} onClick={() => setPage("suggestions")} aria-label="Suggestions" title="Suggestions"><MessageSquarePlus size={20} aria-hidden /><span>Suggestions</span></button>
          <button type="button" className={"navbtn" + (page === "settings" ? " on" : "")} onClick={() => setPage("settings")} aria-label="Settings" title="Settings"><SettingsIcon size={20} aria-hidden /><span>Settings</span></button>
          <button type="button" className="user-chip" onClick={() => setPage("settings")}>
            <strong>{userLabel}</strong>
            <span>{settings.shopName} · workspace</span>
          </button>
        </div>
      </aside>
      <main className="main">
        {msg && <div className="toast ok" role="status">{msg}</div>}
        {err && <div className="toast error" role="alert">{err}</div>}
        {!inTauri && <div className="browser-hint">Preview mode — install the desktop app for customer QR and real printing.</div>}
        {page === "home" && <HomePage c={ctx} />}
        {page === "queue" && <Queue {...ctx} />}
        {page === "files" && <FilesPage {...ctx} />}
        {page === "transfer" && <TransferPage c={ctx} />}
        {page === "pdf" && <Editor {...ctx} />}
        {page === "ink" && <InkPage c={ctx} />}
        {page === "devices" && <DevicesPage {...ctx} />}
        {page === "shop" && settings.shopMode && <ShopPage c={ctx} />}
        {page === "suggestions" && <Suggestions shopName={settings.shopName} ownerName={settings.ownerName} email={email} />}
        {page === "settings" && <SettingsPage {...ctx} onSignOut={() => { signOutLocal(); localStorage.removeItem(LS.auth); setAuthed(false); }} />}
      </main>
    </div>
  );
}

type Ctx = {
  settings: Settings; patch: (p: Partial<Settings>) => void; docs: DocItem[];
  setDocs: React.Dispatch<React.SetStateAction<DocItem[]>>; jobs: Job[];
  setJobs: React.Dispatch<React.SetStateAction<Job[]>>;
  addFiles: (f: FileList | File[], s?: DocItem["source"]) => Promise<void>;
  addBytes: (n: string, b: Uint8Array, s?: DocItem["source"]) => void;
  queueDoc: (d: DocItem, openQueue?: boolean) => void; setJob: (id: string, s: JobStatus) => void;
  flash: (m: string) => void; fail: (e: unknown) => void; setPage: (p: Page) => void; email: string;
};
const Head = ({ title, sub }: { title: string; sub: string }) => (
  <div className="pagehead"><h1>{title}</h1><div className="muted">{sub}</div></div>
);
const Toggle = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <label className="switch" aria-label={label}><input type="checkbox" aria-label={label} checked={on} onChange={(e) => onChange(e.target.checked)} /><span /></label>
);

function Auth({ onDone, patch }: { onDone: (email: string) => void; patch: (p: Partial<Settings>) => void }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [shop, setShop] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(""); try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); } };
  return (
    <div className="authwrap"><div className="card authcard">
      <h1 className="brand-row"><img className="brand-mark" src="/printhub.svg" alt="" width="36" height="36" />PrintHub</h1>
      <p className="muted">Shop counter app — sign in, then receive files, print, and manage the queue on this computer.</p>
      {!apiConfigured && <div className="notice" style={{ marginBottom: 14 }}><strong>API not set.</strong> Create <code>apps/desktop/.env</code> with <code>VITE_API_URL=http://95.217.40.106:8800</code> (test server), or use <strong>Local test mode</strong>.</div>}
      {err && <div className="error" style={{ marginBottom: 12 }}>{err}</div>}
      {mode === "up" && <div className="field"><label htmlFor="shop">Shop name</label><input id="shop" value={shop} onChange={(e) => setShop(e.target.value)} placeholder="e.g. Sri Sai Xerox" /></div>}
      <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="demo@printhub.shop" /></div>
      <div className="field"><label htmlFor="password">Password</label><input id="password" type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••" /></div>
      {mode === "in" && <button type="button" className="btn" style={{ width: "100%" }} disabled={busy || !apiConfigured} onClick={() => run(async () => { const u = await apiLogin(email, pw); onDone(u.identities[0]?.email ?? email); })}>Sign in</button>}
      {mode === "up" && <button type="button" className="btn" style={{ width: "100%" }} disabled={busy || !apiConfigured} onClick={() => run(async () => { const u = await apiRegister(email, pw, shop); patch({ shopName: shop || u.shop_name }); onDone(u.identities[0]?.email ?? email); })}>Create free account</button>}
      <div className="row" style={{ marginTop: 14 }}>
        <button type="button" className="btn small secondary" onClick={() => setMode(mode === "up" ? "in" : "up")}>{mode === "up" ? "Already have an account" : "Create account"}</button>
      </div>
      <hr style={{ border: 0, borderTop: "1px solid var(--border)", margin: "18px 0" }} />
      <button type="button" className="btn secondary" style={{ width: "100%" }} onClick={() => onDone("test-mode@local")}>Continue in local test mode</button>
      <p className="small muted">No server needed. For real use, create a free account when the API is running.</p>
    </div></div>
  );
}

function ShopSetup({ settings, patch }: { settings: Settings; patch: (p: Partial<Settings>) => void }) {
  const [f, setF] = useState({ shopName: "", ownerName: "", phone: "", address: "", deviceName: "Office PC", shopMode: false });
  return (
    <div className="authwrap"><div className="card authcard">
      <img className="brand-mark" src="/printhub.svg" alt="" width="36" height="36" /><h1>Welcome to PrintHub</h1><p className="muted">Free printing workspace. Set a name for this computer and your shop or office.</p>
      <div className="field"><label htmlFor="device">Display name for this computer</label>
        <input id="device" value={f.deviceName} onChange={(e) => setF({ ...f, deviceName: e.target.value })} placeholder="Office PC" /></div>
      <div className="field"><label htmlFor="workspace">Shop or workspace name *</label>
        <input id="workspace" value={f.shopName} onChange={(e) => setF({ ...f, shopName: e.target.value })} placeholder="e.g. Sri Sai Xerox, Warangal" /></div>
      {(["ownerName", "phone"] as const).map((k) => (
        <div className="field" key={k}><label htmlFor={k}>{{ ownerName: "Your name (optional)", phone: "Mobile (optional)" }[k]}</label>
          <input id={k} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>
      ))}
      <label className="row" style={{ fontWeight: 500, color: "var(--text)", marginBottom: 14 }}>
        <input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={f.shopMode}
          onChange={(e) => setF({ ...f, shopMode: e.target.checked })} />
        Printing shop mode (services, rates, cyber café tools)</label>
      <button type="button" className="btn block" disabled={!f.shopName.trim()} onClick={() => patch({ ...settings, ...f })}>Continue</button>
    </div></div>
  );
}

function useCustomerQr(c: Ctx) {
  const s = c.settings;
  const [srv, setSrv] = useState<ServerStatus | null>(null);
  const [qr, setQr] = useState("");
  useEffect(() => { if (inTauri) serverStatus().then(setSrv).catch(() => {}); }, []);
  useEffect(() => { if (srv?.url) QRCode.toDataURL(srv.url, { width: 240, margin: 1 }).then(setQr).catch(() => {}); }, [srv?.url]);
  async function toggle() {
    if (!inTauri) { c.flash("Install the desktop app to turn on customer QR uploads."); return; }
    try {
      if (srv?.running) { setSrv(await stopServer()); c.flash("Receive mode stopped."); }
      else {
        const st = await startServer({ port: s.serverPort, token: s.serverToken, shopName: s.shopName, pricingEnabled: s.pricingEnabled, bwRate: s.bwRate, colourRate: s.colourRate, minimumOrder: s.minimumOrder });
        setSrv(st); c.flash("Receive mode on — show the QR to customers.");
      }
    } catch (e) { c.fail(e); }
  }
  return { srv, qr, toggle };
}

function ReceiveQrPanel({ c }: { c: Ctx }) {
  const { srv, qr, toggle } = useCustomerQr(c);
  return (
    <>
      <p className="small muted">Same Wi‑Fi as this PC · customer needs no app</p>
      <div className="row" style={{ margin: "12px 0" }}>
        <span className={"pill " + (srv?.running ? "green" : "")}>{srv?.running ? "Receiving" : "Off"}</span>
      </div>
      <button type="button" className="btn block" onClick={toggle}>{srv?.running ? "Stop receiving" : "Start receive (QR)"}</button>
      {srv?.running && qr && <img src={qr} alt="Customer QR" width="100%" style={{ maxWidth: 260, marginTop: 14, borderRadius: 8 }} />}
    </>
  );
}

const fmtTime = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function queueStatusUi(s: JobStatus): { label: string; cls: string } {
  if (s === "collected") return { label: "Completed", cls: "green" };
  if (s === "printing") return { label: "Printing", cls: "green" };
  if (s === "ready") return { label: "Completed", cls: "green" };
  if (s === "failed") return { label: "Failed", cls: "red" };
  if (s === "cancelled") return { label: "Cancelled", cls: "red" };
  return { label: "Waiting…", cls: "amber" };
}

function HomePage({ c }: { c: Ctx }) {
  const { srv, qr, toggle } = useCustomerQr(c);
  const [sel, setSel] = useState("");
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [printer, setPrinter] = useState("");
  const [printers, setPrinters] = useState<PrinterInfo[]>([]);
  const [drag, setDrag] = useState(false);
  const [previewMode, setPreviewMode] = useState<"original" | "ink">("original");
  const [inkOn, setInkOn] = useState(false);
  const [inkUrl, setInkUrl] = useState("");
  const [zoom, setZoom] = useState(100);
  const input = useRef<HTMLInputElement>(null);
  const doc = c.docs.find((d) => d.id === sel) ?? c.docs[0];
  const isPdf = Boolean(doc && (doc.mime === "application/pdf" || /\.pdf$/i.test(doc.name)));
  const docUrl = doc?.dataUrl;

  useEffect(() => { if (c.docs[0] && !sel) setSel(c.docs[0].id); }, [c.docs, sel]);
  useEffect(() => {
    listPrinters().then(setPrinters).catch(() => setPrinters([{ name: "HP LaserJet (sample)", status: "Ready", is_default: true }]));
  }, []);
  useEffect(() => {
    const def = printers.find((p) => p.is_default)?.name ?? printers[0]?.name ?? "";
    if (def && !printer) setPrinter(def);
  }, [printers, printer]);

  useEffect(() => {
    if (previewMode !== "ink" || !docUrl || !isPdf || !inkOn) { setInkUrl(""); return; }
    let dead = false;
    import("./lib/inkSaver").then(({ previewInkSaver }) =>
      previewInkSaver(docUrl, "smart", 50, false).then((p) => { if (!dead) setInkUrl(p.optimizedUrl); }));
    return () => { dead = true; };
  }, [previewMode, inkOn, isPdf, docUrl]);

  const total = doc && c.settings.pricingEnabled ? quote(c.settings, doc.pages, doc.options) : null;
  const queueRows = c.jobs.slice(0, 6);

  return (<>
    <div className="page-top">
      <div>
        <h1>Print requests</h1>
        <p className="muted small" style={{ margin: "4px 0 0" }}>Receive and manage incoming documents.</p>
      </div>
      <div className="row">
        <span className="status-pill">{c.settings.deviceName} · <span className="printer-ready">Online</span></span>
        <button type="button" className="btn ghost small" onClick={() => setReceiveOpen(true)}><QrCode size={16} aria-hidden /> Receive files</button>
        <button type="button" className="btn small" onClick={() => input.current?.click()}><Plus size={16} aria-hidden /> Add files</button>
      </div>
    </div>

    <div className="hero-cards">
      <div className="card hero-card">
        <h3><QrCode size={18} aria-hidden /> Receive from phone</h3>
        <p className="small muted">Customer scans on shop Wi‑Fi</p>
        <div className="row" style={{ marginTop: 10 }}>
          {srv?.running && qr ? <img className="qr-mini" src={qr} alt="QR" /> : <button type="button" className="btn small" onClick={toggle}>{srv?.running ? "Stop" : "Start QR"}</button>}
        </div>
      </div>
      <button type="button"
        className={"card hero-card drop-hero" + (drag ? " over" : "")}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); c.addFiles(e.dataTransfer.files); }}
        onClick={() => input.current?.click()}
      >
        <strong><Upload size={18} aria-hidden /> Open a document</strong>
        <span className="small muted">Drag and drop PDF or image</span>
      </button>
      <button type="button" className="card hero-card ink-hero" style={{ textAlign: "left", border: "1px solid var(--border)" }} onClick={() => c.setPage("ink")}>
        <h3><Droplets size={18} aria-hidden /> Ink saver</h3>
        <p className="small muted">Lighter backgrounds, readable text</p>
        <span className="pill green" style={{ marginTop: 8 }}>Smart mode</span>
      </button>
    </div>
    <input ref={input} type="file" multiple accept=".pdf,.jpg,.jpeg,.png" hidden onChange={(e) => e.target.files && c.addFiles(e.target.files)} />

    <div className="workspace">
      <CategoryPanel title={`Incoming files (${c.docs.length})`}>
        {c.docs.length === 0 && <p className="small muted">No files yet.</p>}
        {c.docs.map((d) => (
          <button key={d.id} type="button" className={"file-item" + (doc?.id === d.id ? " on" : "")} onClick={() => setSel(d.id)}>
            <strong className="small">{d.name}</strong>
            <div className="small muted">{fmtSize(d.size)} · {d.pages} pages · {fmtTime(d.createdAt)}</div>
          </button>
        ))}
      </CategoryPanel>

      <section className="panel">
        <div className="panel-title">{doc?.name ?? "Preview"}</div>
        <div className="panel-body">
          <div className="preview-toolbar">
            <div className="seg" style={{ maxWidth: 220 }}>
              <button type="button" className={previewMode === "original" ? "on" : ""} onClick={() => setPreviewMode("original")}>Original</button>
              <button type="button" className={previewMode === "ink" ? "on" : ""} disabled={!isPdf || !inkOn} onClick={() => setPreviewMode("ink")}><Droplets size={18} aria-hidden /> Ink saver</button>
            </div>
          </div>
          <div className="preview-frame">
            {!doc && <p className="muted" style={{ padding: 20 }}>Select a file</p>}
            {doc && previewMode === "ink" && inkUrl && <img src={inkUrl} alt="Ink saver preview" />}
            {doc && (previewMode === "original" || !inkUrl) && (doc.mime.startsWith("image")
              ? <img src={doc.dataUrl} alt={doc.name} style={{ transform: `scale(${zoom / 100})` }} />
              : <iframe src={doc.dataUrl} title={doc.name} />)}
          </div>
          <div className="preview-foot">
            <span>{doc ? `1 / ${doc.pages}` : "—"}</span>
            <span className="row">
              <button type="button" className="btn small secondary" onClick={() => setZoom((z) => Math.max(50, z - 10))} aria-label="Zoom out"><Minus size={16} aria-hidden /></button>
              {zoom}%
              <button type="button" className="btn small secondary" onClick={() => setZoom((z) => Math.min(150, z + 10))} aria-label="Zoom in"><Plus size={16} aria-hidden /></button>
            </span>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">Print settings</div>
        <div className="panel-body print-form">
          {!doc && <p className="muted">Select a document.</p>}
          {doc && <>
            <div className="field"><label htmlFor="printer">Printer</label>
              <select id="printer" value={printer} onChange={(e) => setPrinter(e.target.value)}>
                {printers.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
                {!printers.length && <option value="">Default printer</option>}
              </select>
              <span className="printer-ready"><CircleCheck size={18} aria-hidden /> Ready</span></div>
            <div className="field"><label htmlFor="copies">Copies</label>
              <input id="copies" type="number" min={1} value={doc.options.copies}
                onChange={(e) => c.setDocs((x) => x.map((y) => y.id === doc.id ? { ...y, options: { ...y.options, copies: Math.max(1, Number(e.target.value) || 1) } } : y))} /></div>
            <div className="grid2">
              <div className="field"><label htmlFor="pages">Pages</label>
                <input id="pages" placeholder={`All ${doc.pages}`} value={doc.options.pageRange}
                  onChange={(e) => c.setDocs((x) => x.map((y) => y.id === doc.id ? { ...y, options: { ...y.options, pageRange: e.target.value } } : y))} /></div>
              <div className="field"><label htmlFor="paper">Paper</label>
                <select id="paper" value={doc.options.paper} onChange={(e) => c.setDocs((x) => x.map((y) => y.id === doc.id ? { ...y, options: { ...y.options, paper: e.target.value as PrintOptions["paper"] } } : y))}>
                  {["A4", "A3", "A5", "Legal"].map((p) => <option key={p}>{p}</option>)}</select></div>
              <div className="field"><label htmlFor="colour">Colour</label>
                <select id="colour" value={doc.options.colour} onChange={(e) => c.setDocs((x) => x.map((y) => y.id === doc.id ? { ...y, options: { ...y.options, colour: e.target.value as "bw" | "colour" } } : y))}>
                  <option value="bw">Black &amp; white</option><option value="colour">Colour</option></select></div>
              <div className="field"><label htmlFor="sides">Sides</label>
                <select id="sides" value={doc.options.sides} onChange={(e) => c.setDocs((x) => x.map((y) => y.id === doc.id ? { ...y, options: { ...y.options, sides: e.target.value as "single" | "double" } } : y))}>
                  <option value="single">Single-sided</option><option value="double">Double-sided</option></select></div>
            </div>
            <div className="spread">
              <span className="small">Smart ink saver</span>
              <Toggle label="Ink saver" on={inkOn} onChange={(v) => { setInkOn(v); if (v) setPreviewMode("ink"); else setPreviewMode("original"); }} />
            </div>
            {c.settings.pricingEnabled && total !== null && <div><div className="small muted">Order total</div><div className="order-total">₹{total.toFixed(2)}</div></div>}
            <div className="row" style={{ marginTop: "auto", paddingTop: 12 }}>
              <button type="button" className="btn secondary" style={{ flex: 1 }} onClick={() => pdf.download(doc.dataUrl, doc.name)}>Save PDF</button>
              <button type="button" className="btn" style={{ flex: 1 }} onClick={() => c.queueDoc(doc)}><Printer size={18} aria-hidden /> Print document</button>
            </div>
          </>}
        </div>
      </section>
    </div>

    <section className="queue-section">
      <div className="spread" style={{ marginBottom: 12 }}>
        <strong>Print queue</strong>
        <button type="button" className="linkish" onClick={() => c.setPage("queue")}>View queue <ArrowRight size={16} aria-hidden /></button>
      </div>
      <table className="queue-table">
        <thead><tr><th>#</th><th>Document</th><th>Pages</th><th>Copies</th><th>Printer</th><th>Status</th><th>Time</th></tr></thead>
        <tbody>
          {queueRows.length === 0 && <tr><td colSpan={7} className="muted">No jobs in queue yet.</td></tr>}
          {queueRows.map((j, i) => {
            const st = queueStatusUi(j.status);
            return (
              <tr key={j.id}>
                <td>{i + 1}</td>
                <td><div className="doc-cell"><span className="doc-icon">PDF</span>{j.title}</div></td>
                <td>{j.pages}</td>
                <td>{j.options?.copies ?? 1}</td>
                <td>{printer || "Default"}</td>
                <td><span className={"pill " + st.cls}>{st.label}</span></td>
                <td>{fmtTime(j.createdAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>

    <Modal open={receiveOpen} title="Receive files" onClose={() => setReceiveOpen(false)}>
      <ReceiveQrPanel c={c} />
    </Modal>
  </>);
}

function CategoryPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel">
      <div className="panel-title">{title}</div>
      <div className="panel-body">{children}</div>
    </section>
  );
}


function TransferPage({ c }: { c: Ctx }) {
  const [pairOpen, setPairOpen] = useState(false);
  const [pair, setPair] = useState<{ code: string; qr_payload: string } | null>(null);
  const [pairQr, setPairQr] = useState("");
  useEffect(() => { if (pair) QRCode.toDataURL(pair.qr_payload, { width: 220, margin: 1 }).then(setPairQr).catch(() => {}); }, [pair]);
  return (<>
    <Head title="Transfer" sub="Customer uploads and link another computer to your account." />
    <div className="grid two">
      <div className="card">
        <h2>Customer upload (QR)</h2>
        <ReceiveQrPanel c={c} />
      </div>
      <div className="card">
        <h2>Link another computer</h2>
        <p className="small muted">Pair a second shop PC or office laptop to the same account.</p>
        <button type="button" className="btn" onClick={async () => {
          try { setPair(await createPairingCode()); setPairOpen(true); } catch (e) { c.fail(e); }
        }}>Show pairing QR</button>
        <p className="small muted" style={{ marginTop: 12 }}>Transfer history is stored locally on each device.</p>
      </div>
    </div>
    <Modal open={pairOpen} title="Link computer" onClose={() => setPairOpen(false)}>
      {pairQr && <img src={pairQr} alt="Pairing" width="100%" style={{ maxWidth: 240 }} />}
      {pair && <p className="small">Or enter code: <code>{pair.code}</code></p>}
    </Modal>
  </>);
}

function InkPage({ c }: { c: Ctx }) {
  const [sel, setSel] = useState("");
  const doc = c.docs.find((d) => d.id === sel) ?? c.docs[0];
  const pdfs = c.docs.filter((d) => d.mime === "application/pdf" || /\.pdf$/i.test(d.name));
  return (<>
    <Head title="Ink saver" sub="Compare original vs optimized before printing. Estimates only — verify on your printer." />
    {pdfs.length === 0 && <div className="notice">Add a PDF under Files or Counter first.</div>}
    {pdfs.length > 0 && (
      <div className="field" style={{ maxWidth: 480 }}>
        <label htmlFor="document">Document</label>
        <select id="document" value={doc?.id ?? ""} onChange={(e) => setSel(e.target.value)}>
          {pdfs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>
    )}
    {doc && <InkSaverPanel c={c} doc={doc} open />}
  </>);
}

function ShopPage({ c }: { c: Ctx }) {
  const [tab, setTab] = useState<"services" | "billing">("services");
  return (<>
    <Head title="Shop mode" sub="Optional services and billing for printing shops — hidden when shop mode is off." />
    <div className="seg" style={{ maxWidth: 360, marginBottom: 16 }}>
      <button type="button" className={tab === "services" ? "on" : ""} onClick={() => setTab("services")}>Services</button>
      <button type="button" className={tab === "billing" ? "on" : ""} onClick={() => setTab("billing")}>Billing</button>
    </div>
    {tab === "services" ? <Services {...c} embedded /> : <Pricing {...c} embedded />}
  </>);
}

function DevicesPage(c: Ctx) {
  return (<>
    <Head title="Devices" sub="Printers on this computer and other PCs linked to your account." />
    <Printers {...c} embedded />
    <MyDevices c={c} embedded />
  </>);
}

function OptionsEditor({ o, onChange }: { o: PrintOptions; onChange: (o: PrintOptions) => void }) {
  return (<div className="grid" style={{ gap: 10 }}>
    <div><span className="field-name">Colour</span><fieldset aria-label="Colour" className="seg">
      <button type="button" aria-pressed={o.colour === "bw"} className={o.colour === "bw" ? "on" : ""} onClick={() => onChange({ ...o, colour: "bw" })}>Black & white</button>
      <button type="button" aria-pressed={o.colour === "colour"} className={o.colour === "colour" ? "on" : ""} onClick={() => onChange({ ...o, colour: "colour" })}>Colour</button></fieldset></div>
    <div><span className="field-name">Sides</span><fieldset aria-label="Sides" className="seg">
      <button type="button" aria-pressed={o.sides === "single"} className={o.sides === "single" ? "on" : ""} onClick={() => onChange({ ...o, sides: "single" })}>Single-sided</button>
      <button type="button" aria-pressed={o.sides === "double"} className={o.sides === "double" ? "on" : ""} onClick={() => onChange({ ...o, sides: "double" })}>Double-sided</button></fieldset></div>
    <div className="grid" style={{ gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
      <div><label htmlFor="copies">Copies</label><input id="copies" type="number" min={1} max={200} value={o.copies} onChange={(e) => onChange({ ...o, copies: Math.max(1, Number(e.target.value) || 1) })} /></div>
      <div><label htmlFor="paper">Paper</label><select id="paper" value={o.paper} onChange={(e) => onChange({ ...o, paper: e.target.value as PrintOptions["paper"] })}>
        {["A4", "A3", "A5", "Legal"].map((p) => <option key={p}>{p}</option>)}</select></div>
      <div><label htmlFor="pages-blank-all">Pages (blank = all)</label><input id="pages-blank-all" value={o.pageRange} placeholder="1-5, 8" onChange={(e) => onChange({ ...o, pageRange: e.target.value })} /></div>
    </div>
  </div>);
}

function FilesPage(c: Ctx) {
  const [sel, setSel] = useState<string>(""); const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const doc = c.docs.find((d) => d.id === sel) ?? c.docs[0];
  return (<>
    <Head title="Files" sub="From customer QR or from this PC. Everything stays on this computer." />
    <section aria-label="Upload files" className={"drop" + (over ? " over" : "")} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); c.addFiles(e.dataTransfer.files); }}>
      <strong>Drop PDF / JPG / PNG here</strong><div className="muted small">or</div>
      <button type="button" className="btn" onClick={() => input.current?.click()}><Upload size={18} aria-hidden /> Choose files</button>
      <input ref={input} type="file" multiple accept=".pdf,.jpg,.jpeg,.png" hidden onChange={(e) => e.target.files && c.addFiles(e.target.files)} />
      <div className="small muted" style={{ marginTop: 8 }}>Max 25 MB per file · auto-cleanup after {c.settings.retentionDays} day(s) · duplicates detected by hash</div>
    </section>
    <div className="grid doc-split" style={{ marginTop: 16, alignItems: "start" }}>
      <div className="card"><h2>Workspace ({c.docs.length})</h2>
        {c.docs.length === 0 && <p className="muted">No documents yet.</p>}
        <table className="queue-table"><thead><tr><th>File</th><th>Pages</th><th>Size</th><th>Source</th><th></th></tr></thead><tbody>
          {c.docs.map((d) => <tr key={d.id} onClick={() => setSel(d.id)} style={{ cursor: "pointer", background: doc?.id === d.id ? "#f2f7fc" : undefined }}>
            <td><strong>{d.name}</strong>{d.duplicate && <> <span className="pill amber">duplicate</span></>}<div className="small muted">{new Date(d.createdAt).toLocaleString()}</div></td>
            <td className="num">{d.pages}</td><td className="num">{fmtSize(d.size)}</td><td>{d.source}</td>
            <td><button type="button" className="btn small danger" onClick={(e) => { e.stopPropagation(); c.setDocs((x) => x.filter((y) => y.id !== d.id)); }}>Delete</button></td></tr>)}
        </tbody></table>
      </div>
      {doc && <div className="card"><h2>{doc.name}</h2>
        {doc.mime.startsWith("image") ? <img className="preview" src={doc.dataUrl} alt={doc.name} />
          : <iframe className="preview" src={doc.dataUrl} title={doc.name} />}
        <div style={{ marginTop: 14 }}><OptionsEditor o={doc.options}
          onChange={(o) => c.setDocs((x) => x.map((y) => y.id === doc.id ? { ...y, options: o } : y))} /></div>
        {c.settings.pricingEnabled && <p><strong>Price: ₹{quote(c.settings, doc.pages, doc.options)}</strong> <span className="muted small">({doc.pages} pages)</span></p>}
        <div className="row" style={{ marginTop: 12 }}>
          <button type="button" className="btn" onClick={() => c.queueDoc(doc)}>Send to print queue</button>
          <button type="button" className="btn secondary" onClick={() => pdf.download(doc.dataUrl, doc.name)}>Download / export</button>
          <button type="button" className="btn secondary" onClick={() => c.setPage("pdf")}>Open PDF tools</button>
        </div>
      </div>}
    </div>
  </>);
}

function Editor(c: Ctx) {
  const [sel, setSel] = useState(""); const [range, setRange] = useState(""); const [busy, setBusy] = useState(false);
  const [mergeSel, setMergeSel] = useState<string[]>([]);
  const doc = c.docs.find((d) => d.id === sel) ?? c.docs[0];
  const pdfs = c.docs.filter((d) => d.mime === "application/pdf" || /\.pdf$/i.test(d.name));
  const images = c.docs.filter((d) => d.mime.startsWith("image"));
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); c.flash("Done — edited file added to Documents and downloaded. Original unchanged."); } catch (e) { c.fail(e); } finally { setBusy(false); } };
  const base = (n: string) => n.replace(/\.[^.]+$/, "");
  return (<>
    <Head title="PDF tools" sub="Merge, split, rotate, passport layout — original file stays unchanged." />
    {c.docs.length === 0 && <div className="notice">Add a document under Files or Counter first.</div>}
    {doc && <div className="grid two" style={{ alignItems: "start" }}>
      <div className="card"><h2>Document</h2>
        <div className="field"><label htmlFor="select-document">Select document</label>
          <select id="select-document" value={doc.id} onChange={(e) => setSel(e.target.value)}>{c.docs.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.pages} pages)</option>)}</select></div>
        {doc.mime.startsWith("image") ? <img className="preview" src={doc.dataUrl} alt={doc.name} /> : <iframe className="preview" src={doc.dataUrl} title={doc.name} />}
        <div className="field" style={{ marginTop: 12 }}><label htmlFor="page-range-for-tools-blank-all-example-1-5-8">Page range for tools (blank = all, example 1-5, 8)</label>
          <input id="page-range-for-tools-blank-all-example-1-5-8" value={range} onChange={(e) => setRange(e.target.value)} placeholder="All pages" /></div>
      </div>
      <div className="card"><h2>Tools</h2>
        <div className="grid" style={{ gap: 9 }}>
          <button type="button" className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}-rotated.pdf`, await pdf.rotatePdf(doc.dataUrl, range)))}><RotateCw size={18} aria-hidden /> Rotate pages 90°</button>
          <button type="button" className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}-trimmed.pdf`, await pdf.deletePages(doc.dataUrl, range || "1")))}>Delete selected pages</button>
          <button type="button" className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}-extract.pdf`, await pdf.extractPages(doc.dataUrl, range)))}>Extract / split pages</button>
          <button type="button" className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}-compressed.pdf`, await pdf.compressPdf(doc.dataUrl)))}>Compress PDF (basic)</button>
          {doc.mime.startsWith("image") && <>
            <button type="button" className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}.pdf`, await pdf.imageToPdf(doc.dataUrl)))}>Image to PDF (A4)</button>
            <button type="button" className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}-passport.pdf`, await pdf.passportSheet(doc.dataUrl)))}>Passport photo sheet (8 copies)</button>
            <button type="button" className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}-idcard.pdf`, await pdf.idCardSheet(doc.dataUrl)))}>ID card layout (front + back)</button>
          </>}
        </div>
        <h3 style={{ marginTop: 20 }}>Merge PDFs</h3>
        {pdfs.map((d) => <label key={d.id} className="row" style={{ fontWeight: 400, color: "var(--text)", marginBottom: 6 }}>
          <input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={mergeSel.includes(d.id)}
            onChange={(e) => setMergeSel(e.target.checked ? [...mergeSel, d.id] : mergeSel.filter((x) => x !== d.id))} /> {d.name}</label>)}
        <button type="button" className="btn" disabled={busy || mergeSel.length < 2}
          onClick={() => run(async () => c.addBytes("merged.pdf", await pdf.mergePdfs(c.docs.filter((d) => mergeSel.includes(d.id)).map((d) => d.dataUrl))))}>
          Merge selected ({mergeSel.length})</button>
        <p className="small muted">Crop, rearrange, annotations and pages-per-sheet: planned native tools. Passport/ID/compress above are basic working implementations — check the sheet before printing.</p>
        {images.length > 0 && <p className="small muted">Tip: select a photo above for passport / ID layouts.</p>}
      </div>
    </div>}
    {doc && <InkSaverPanel c={c} doc={doc} />}
  </>);
}

/** Optional, collapsed by default. Default mode Standard = original untouched. */
function InkSaverPanel({ c, doc, open }: { c: Ctx; doc: DocItem; open?: boolean }) {
  const [mode, setMode] = useState<InkMode>("standard");
  const [strength, setStrength] = useState(50);
  const [grey, setGrey] = useState(false);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [prev, setPrev] = useState<InkPreview | null>(null);
  const isPdf = doc.mime === "application/pdf" || /\.pdf$/i.test(doc.name);
  const base = doc.name.replace(/\.[^.]+$/, "");
  const noChange = mode === "standard" || mode === "protected";
  async function doPreview() {
    setBusy(true);
    try { const { previewInkSaver } = await import("./lib/inkSaver"); setPrev(await previewInkSaver(doc.dataUrl, mode, strength, grey)); }
    catch (e) { c.fail(e); } finally { setBusy(false); }
  }
  async function doApply() {
    if (mode === "textonly" && !approved) { c.fail("Text Only removes decorative images — tick the approval box first."); return; }
    setBusy(true);
    try {
      const { applyInkSaver } = await import("./lib/inkSaver"); const r = await applyInkSaver(doc.dataUrl, mode, strength, grey);
      c.addBytes(`${base}-inksaver.pdf`, r.bytes);
      c.flash(`Ink-saver copy added to Documents (illustrative index 100 → ${r.stats.afterIndex}). Original unchanged — compare before printing.`);
      setPrev(null);
    } catch (e) { c.fail(e); } finally { setBusy(false); }
  }
  return (
    <details className="card" style={{ marginTop: 16 }} open={open}>
      <summary style={{ cursor: "pointer", fontWeight: 700, color: "var(--text)" }}>
        Ink saver {open ? "" : <span className="muted small" style={{ fontWeight: 400 }}>— optional</span>}
      </summary>
      <div style={{ marginTop: 14 }}>
        {!isPdf && <p className="muted small">Select a PDF document above to use ink saver.</p>}
        {isPdf && <>
          <div className="field"><label htmlFor="mode">Mode</label>
            <select id="mode" value={mode} onChange={(e) => { setMode(e.target.value as InkMode); setPrev(null); }}>
              {INK_MODES.map((m) => <option key={m.id} value={m.id}>{m.label} — {m.hint}</option>)}
            </select></div>
          {mode === "custom" && <div className="field"><label htmlFor="strength-strength">Strength: {strength}%</label>
            <input id="strength-strength" type="range" min={5} max={100} value={strength} onChange={(e) => setStrength(Number(e.target.value))} /></div>}
          {(mode === "smart" || mode === "custom") && <label className="row" style={{ fontWeight: 400, color: "var(--text)", marginBottom: 10 }}>
            <input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={grey} onChange={(e) => setGrey(e.target.checked)} />
            Convert photo-like areas to grayscale</label>}
          {mode === "textonly" && <label className="row" style={{ fontWeight: 400, color: "var(--text)", marginBottom: 10 }}>
            <input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={approved} onChange={(e) => setApproved(e.target.checked)} />
            I approve removing decorative images/backgrounds from this document</label>}
          {noChange && <p className="small muted">{mode === "protected"
            ? "Protected: print the original exactly. Use this for official documents, QR codes, barcodes, signatures and stamps."
            : "Standard: original document prints unchanged. Choose Smart Saver or Economy to preview an optimized copy."}</p>}
          <div className="row">
            <button type="button" className="btn secondary" disabled={busy || noChange} onClick={doPreview}>{busy ? "Working…" : "Preview original vs optimized"}</button>
            <button type="button" className="btn" disabled={busy || noChange} onClick={doApply}>Apply — save ink-saver copy</button>
            {prev && <button type="button" className="btn secondary" disabled={busy} onClick={() => setPrev(null)}>Discard preview</button>}
          </div>
          {prev && <>
            <div className="grid two" style={{ marginTop: 14, alignItems: "start" }}>
              <div><span className="field-name">Original (page 1)</span><img className="preview" src={prev.originalUrl} alt="Original page 1" /></div>
              <div><span className="field-name">Optimized (page 1)</span><img className="preview" src={prev.optimizedUrl} alt="Optimized page 1" /></div>
            </div>
            <p style={{ marginTop: 10 }}><strong>Illustrative ink index: {prev.stats.beforeIndex} → {prev.stats.afterIndex}</strong>
              {" "}({prev.stats.reductionPct}% theoretical reduction, page 1 estimate)</p>
          </>}
          <p className="small muted">Estimate only — actual savings depend on printer, driver, ink/toner, paper and document. Verify readability with a test print.
            Optimized copy is rasterised (page images); text/QR/barcode protection is heuristic, so use Protected mode for official documents. Original file is never changed.</p>
        </>}
      </div>
    </details>
  );
}

function QueueJobActions({ c, j, doPrint }: { c: Ctx; j: Job; doPrint: (job: Job) => void }) {
  return (
    <div className="row job-actions">
      {j.status === "received" && <><button type="button" className="btn small" onClick={() => c.setJob(j.id, "approved")}>Approve</button>
        <button type="button" className="btn small danger" onClick={() => c.setJob(j.id, "cancelled")}>Reject</button></>}
      {j.status === "approved" && <button type="button" className="btn small" onClick={() => doPrint(j)}><Printer size={18} aria-hidden /> Print</button>}
      {j.status === "printing" && <button type="button" className="btn small" onClick={() => c.setJob(j.id, "ready")}>Mark ready</button>}
      {j.status === "ready" && <button type="button" className="btn small" onClick={() => c.setJob(j.id, "collected")}>Collected</button>}
      {j.status === "failed" && <button type="button" className="btn small" onClick={() => c.setJob(j.id, "approved")}>Review & retry</button>}
    </div>
  );
}

function jobDetails(j: Job): string {
  if (j.kind === "print" && j.options) {
    return `${j.pages} pages · ${j.options.colour === "colour" ? "Colour" : "B&W"} · ${j.options.sides} · ${j.options.paper} · ${j.options.copies} copy`;
  }
  return "Service job";
}

function Queue(c: Ctx) {
  const [printer, setPrinter] = useState("");
  async function doPrint(job: Job) {
    const doc = c.docs.find((d) => d.id === job.docId);
    c.setJob(job.id, "printing");
    try {
      if (inTauri && doc?.savedPath) {
        const r = await printFile({ path: doc.savedPath, printer, copies: job.options?.copies ?? 1, duplex: job.options?.sides === "double" });
        c.flash(r.message + (r.physical_confirmed ? "" : " Confirm the pages came out, then mark Ready."));
      } else {
        c.flash(inTauri ? "Document has no saved file path yet — re-import it in the desktop app to print." : "Browser review mode: printing is simulated. In the installed app this sends to the printer.");
        await new Promise((r) => setTimeout(r, 900));
      }
      c.setJob(job.id, "ready");
    } catch (e) { c.setJob(job.id, "failed"); c.fail(e); }
  }
  return (<>
    <Head title="Print list" sub="New → Approve → Print → Ready → Customer collects token." />
    <div className="card" style={{ marginBottom: 16 }}><div className="row">
      <div style={{ minWidth: 240, flex: 1 }}><label htmlFor="printer-blank-default">Printer (blank = default)</label>
        <input id="printer-blank-default" value={printer} onChange={(e) => setPrinter(e.target.value)} placeholder="Default printer" /></div>
      <button type="button" className="btn secondary" onClick={() => c.setPage("devices")}>Devices</button>
    </div></div>
    <div className="card">
      {c.jobs.length === 0 && <p className="muted empty-hint">Queue is empty. Add a document or let a customer scan your shop QR.</p>}
      <div className="queue-cards">
        {c.jobs.map((j) => (
          <article key={j.id} className="job-card">
            <div className="spread">
              <strong className="token-sm">{j.token}</strong>
              <span className={"pill " + STATUS[j.status].cls}>{STATUS[j.status].label}</span>
            </div>
            <div className="small">{j.title}</div>
            <div className="small muted">{jobDetails(j)} · {new Date(j.createdAt).toLocaleTimeString()}</div>
            {c.settings.pricingEnabled && <div><strong>₹{j.amount}</strong></div>}
            <QueueJobActions c={c} j={j} doPrint={doPrint} />
          </article>
        ))}
      </div>
      <table className="queue-table"><thead><tr><th>Token</th><th>Job</th><th>Details</th>{c.settings.pricingEnabled && <th className="num">Amount</th>}<th>Status</th><th>Actions</th></tr></thead>
        <tbody>{c.jobs.map((j) => <tr key={j.id}>
          <td><strong>{j.token}</strong><div className="small muted">{new Date(j.createdAt).toLocaleTimeString()}</div></td>
          <td>{j.title}{j.note && <div className="small muted">{j.note}</div>}</td>
          <td className="small">{jobDetails(j)}</td>
          {c.settings.pricingEnabled && <td className="num">₹{j.amount}</td>}
          <td><span className={"pill " + STATUS[j.status].cls}>{STATUS[j.status].label}</span></td>
          <td><QueueJobActions c={c} j={j} doPrint={doPrint} /></td></tr>)}
        </tbody></table>
    </div>
  </>);
}

function Services(c: Ctx & { embedded?: boolean }) {
  const [qty, setQty] = useState<Record<string, number>>({});
  const [timerOn, setTimerOn] = useState(false); const [secs, setSecs] = useState(0);
  useEffect(() => { if (!timerOn) return; const t = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(t); }, [timerOn]);
  const mmss = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  function addJob(sid: string) {
    const s = c.settings.services.find((x) => x.id === sid)!;
    const q = Math.max(1, qty[sid] ?? 1);
    const job: Job = { id: uid(), requestNo: nextRequestNo(), token: newToken(), title: `${s.name} × ${q}`, kind: "service", serviceId: sid, status: "received", pages: q, amount: c.settings.pricingEnabled ? s.price * q : 0, createdAt: Date.now() };
    c.setJobs((j) => [job, ...j]); c.flash(`${s.name} job ${job.token} added to queue.`);
  }
  return (<>
    {!c.embedded && <Head title="Internet Shop Services" sub="Optional modules for cyber café / internet centre work. Enable only what your shop offers." />}
    <div className="grid two">
      {c.settings.services.map((s) => (
        <div className="card" key={s.id}>
          <div className="spread"><h3>{s.name}</h3>
            <Toggle label={s.name} on={s.enabled} onChange={(v) => c.patch({ services: c.settings.services.map((x) => x.id === s.id ? { ...x, enabled: v } : x) })} /></div>
          <p className="muted small">{s.hint}{c.settings.pricingEnabled ? ` · ₹${s.price} / ${s.unit}` : ""}</p>
          {s.id === "browsing" && s.enabled && <div style={{ margin: "10px 0" }}>
            <div className="timer">{mmss}</div>
            <div className="row">
              <button type="button" className="btn small" onClick={() => setTimerOn(!timerOn)}>{timerOn ? "Pause" : secs ? "Resume" : "Start session"}</button>
              <button type="button" className="btn small secondary" disabled={!secs} onClick={() => { setQty({ ...qty, browsing: Math.max(1, Math.ceil(secs / 1800)) }); setTimerOn(false); }}>Stop & bill ({Math.max(1, Math.ceil(secs / 1800))} × 30 min)</button>
              <button type="button" className="btn small secondary" onClick={() => { setSecs(0); setTimerOn(false); }}>Reset</button>
            </div></div>}
          {s.enabled && <div className="row">
            <div style={{ width: 110 }}><label htmlFor={"qty-" + s.id}>Qty ({s.unit})</label>
              <input id={"qty-" + s.id} type="number" min={1} value={qty[s.id] ?? 1} onChange={(e) => setQty({ ...qty, [s.id]: Math.max(1, Number(e.target.value) || 1) })} /></div>
            <button type="button" className="btn" onClick={() => addJob(s.id)}>New job</button>
            {c.settings.pricingEnabled && <strong>₹{s.price * Math.max(1, qty[s.id] ?? 1)}</strong>}
          </div>}
        </div>
      ))}
    </div>
  </>);
}

function Pricing(c: Ctx & { embedded?: boolean }) {
  const s = c.settings;
  const num = (k: "bwRate" | "colourRate" | "bwDuplexRate" | "colourDuplexRate" | "minimumOrder", label: string) => (
    <div className="field"><label htmlFor={k}>{label}</label>
      <input id={k} type="number" min={0} step="0.5" value={s[k]} onChange={(e) => c.patch({ [k]: Number(e.target.value) || 0 })} /></div>
  );
  const today = c.jobs.filter((j) => new Date(j.createdAt).toDateString() === new Date().toDateString() && j.status !== "cancelled");
  const month = c.jobs.filter((j) => { const d = new Date(j.createdAt), n = new Date(); return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear() && j.status !== "cancelled"; });
  return (<>
    {!c.embedded && <Head title="Pricing & Billing" sub="Optional. Start without pricing — turn it on only if your shop wants in-app rates and billing." />}
    <div className="card" style={{ marginBottom: 16 }}><div className="spread">
      <div><h2 style={{ margin: 0 }}>Enable pricing & billing</h2>
        <div className="muted small">{s.pricingEnabled ? "Customers see prices; billing and reports show amounts." : "OFF: no prices anywhere. Just upload, view, download, edit, print."}</div></div>
      <Toggle label="Enable pricing" on={s.pricingEnabled} onChange={(v) => c.patch({ pricingEnabled: v })} />
    </div></div>
    {s.pricingEnabled && <>
      <div className="grid two">
        <div className="card"><h2>Print rates (₹)</h2>
          {num("bwRate", "B&W single-sided / page")}{num("bwDuplexRate", "B&W double-sided / sheet")}
          {num("colourRate", "Colour single-sided / page")}{num("colourDuplexRate", "Colour double-sided / sheet")}
          {num("minimumOrder", "Minimum order ₹")}
          <p className="small muted">A3 = 2× A4 · Legal = 1.5× · A5 = 0.6×. Restart the QR server after changing rates so the customer page updates.</p>
        </div>
        <div className="card"><h2>Service prices (₹)</h2>
          {s.services.map((sv) => <div className="field" key={sv.id}><label htmlFor={"price-" + sv.id}>{sv.name} / {sv.unit}</label>
            <input id={"price-" + sv.id} type="number" min={0} value={sv.price} onChange={(e) => c.patch({ services: s.services.map((x) => x.id === sv.id ? { ...x, price: Number(e.target.value) || 0 } : x) })} /></div>)}
        </div>
      </div>
      <div className="grid kpis" style={{ marginTop: 16 }}>
        <div className="card"><div className="muted small">Today</div><div className="token">₹{today.reduce((a, j) => a + j.amount, 0)}</div><div className="small muted">{today.length} jobs</div></div>
        <div className="card"><div className="muted small">This month</div><div className="token">₹{month.reduce((a, j) => a + j.amount, 0)}</div><div className="small muted">{month.length} jobs</div></div>
      </div>
    </>}
  </>);
}

function Printers(c: Ctx & { embedded?: boolean }) {
  const [list, setList] = useState<PrinterInfo[]>([]); const [busy, setBusy] = useState(false);
  const notice = useRef({ flash: c.flash, fail: c.fail });
  notice.current = { flash: c.flash, fail: c.fail };
  async function detect() {
    setBusy(true);
    try { const p = await listPrinters(); setList(p); notice.current.flash(p.length ? `${p.length} printer(s) detected.` : "No printers found. Check the printer is on and connected."); }
    catch (e) { notice.current.fail(e); setList([{ name: "Sample LaserJet (browser review only)", status: "simulated", is_default: true }, { name: "Sample Colour InkTank (browser review only)", status: "simulated", is_default: false }]); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    let dead = false;
    setBusy(true);
    listPrinters().then((p) => {
      if (dead) return;
      setList(p);
      notice.current.flash(p.length ? `${p.length} printer(s) detected.` : "No printers found. Check the printer is on and connected.");
    }).catch((e) => {
      if (dead) return;
      notice.current.fail(e);
      setList([{ name: "Sample LaserJet (browser review only)", status: "simulated", is_default: true }, { name: "Sample Colour InkTank (browser review only)", status: "simulated", is_default: false }]);
    }).finally(() => { if (!dead) setBusy(false); });
    return () => { dead = true; };
  }, []);
  return (<>
    {!c.embedded && <Head title="Printers" sub="Detected from this computer (Windows spooler / macOS CUPS). Existing printers only — no new hardware." />}
    <div className={c.embedded ? "card" : "card"}>
      <div className="spread"><h2 style={{ margin: 0 }}>Connected printers</h2>
        <button type="button" className="btn secondary" disabled={busy} onClick={detect}>{busy ? "Detecting…" : "Detect again"}</button></div>
      {!inTauri && <div className="notice" style={{ margin: "12px 0" }}>Browser review mode — showing samples. Real detection runs in the installed Windows/macOS app.</div>}
      <table className="queue-table"><thead><tr><th>Name</th><th>Status</th><th>Default</th></tr></thead><tbody>
        {list.map((p) => <tr key={p.name}><td><strong>{p.name}</strong></td>
          <td><span className={"pill " + (/ready|idle|normal/i.test(p.status) ? "green" : "amber")}>{p.status}</span></td>
          <td>{p.is_default ? <span className="pill blue">Default</span> : ""}</td></tr>)}
      </tbody></table>
      {list.length === 0 && <p className="muted">No printers detected yet.</p>}
      <p className="small muted">Test each printer with a real document before pilot. Submitted-to-spooler is not proof of physical output — always confirm pages came out.</p>
    </div>
  </>);
}

function SettingsPage(c: Ctx & { onSignOut: () => void }) {
  const s = c.settings;
  const field = (k: "shopName" | "ownerName" | "phone" | "address", label: string) => (
    <div className="field"><label htmlFor={k}>{label}</label><input id={k} value={s[k]} onChange={(e) => c.patch({ [k]: e.target.value })} /></div>
  );
  return (<>
    <Head title="Settings" sub="Profile, privacy, appearance and account." />
    <div className="grid two" style={{ alignItems: "start" }}>
      <div className="card"><h2>Workspace</h2>
        <div className="field"><label htmlFor="computer-name">Computer name</label>
          <input id="computer-name" value={s.deviceName} onChange={(e) => c.patch({ deviceName: e.target.value })} /></div>
        {field("shopName", "Shop / workspace name")}{field("ownerName", "Owner")}{field("phone", "Mobile")}{field("address", "Address")}
        <div className="spread" style={{ marginTop: 14 }}><span>Printing shop mode</span>
          <Toggle label="Shop mode" on={s.shopMode} onChange={(v) => c.patch({ shopMode: v })} /></div>
        <p className="small muted">Shop mode shows services and billing in the sidebar.</p>
        <div className="field" style={{ marginTop: 14 }}><label htmlFor="auto-delete-files-after-days">Auto-delete files after (days)</label>
          <input id="auto-delete-files-after-days" type="number" min={0} value={s.retentionDays} onChange={(e) => c.patch({ retentionDays: Math.max(0, Number(e.target.value) || 0) })} /></div>
        <p className="small muted">Customer QR receive: use <button type="button" className="linkish" onClick={() => c.setPage("transfer")}>Transfer</button> or Counter → Receive files.</p>
      </div>
      <div className="card"><h2>Appearance</h2>
        <div className="spread"><span>Dark mode</span>
          <Toggle label="Dark mode" on={s.darkMode} onChange={(v) => c.patch({ darkMode: v })} /></div>
        {s.shopMode && <div className="spread" style={{ marginTop: 18 }}><span>Enable pricing (₹)</span>
          <Toggle label="Pricing" on={s.pricingEnabled} onChange={(v) => c.patch({ pricingEnabled: v })} /></div>}
        <div className="field" style={{ marginTop: 14 }}><label htmlFor="qr-server-port">QR server port</label>
          <input id="qr-server-port" type="number" value={s.serverPort} onChange={(e) => c.patch({ serverPort: Number(e.target.value) || 8791 })} /></div>
      </div>
      <div className="card"><h2>Account</h2>
        <p className="small muted">Signed in as <strong>{c.email || "local test mode"}</strong>. Free account; works offline after first login. Server holds account + linked-device registration only.</p>
        <div className="row">
          <button type="button" className="btn secondary" onClick={c.onSignOut}>Sign out</button>
          <button type="button" className="btn danger" onClick={async () => { if (confirm("Delete your account? Local documents stay on this computer.")) { try { await deleteAccount(); c.onSignOut(); } catch (e) { c.fail(e); } } }}>Delete account</button>
        </div>
      </div>
      <div className="card"><h2>About</h2>
        <p className="small muted">PrintHub (internal codename) v0.1.0 — completely free, lightweight, local-first.
          Documents, jobs, billing and reports stay in SQLite/filesystem on this computer.
          Future ads, if any: dashboard only — never during editing/printing, never inside documents.</p>
      </div>
    </div>
  </>);
}

function MyDevices({ c, embedded }: { c: Ctx; embedded?: boolean }) {
  const [devs, setDevs] = useState<DeviceInfo[]>([]);
  const [pair, setPair] = useState<{ code: string; qr_payload: string } | null>(null);
  const [qr, setQr] = useState("");
  const signedIn = apiConfigured && Boolean(storedProfile());
  const fail = useRef(c.fail);
  fail.current = c.fail;
  const load = () => { if (signedIn) listDevices().then(setDevs).catch((e) => fail.current(e)); };
  useEffect(() => {
    if (!signedIn) return;
    listDevices().then(setDevs).catch((e) => fail.current(e));
  }, [signedIn]);
  useEffect(() => { if (pair) QRCode.toDataURL(pair.qr_payload, { width: 200, margin: 1 }).then(setQr).catch(() => {}); }, [pair]);
  const wrap = (children: ReactNode) => embedded ? <>{children}</> : <div className="card">{children}</div>;
  return wrap(<>
      <h2>Linked computers</h2>
      <p className="small muted">One account, many computers. Link a new computer with a pairing QR (like WhatsApp linked devices) — documents stay on each computer.</p>
      {!signedIn && <div className="notice">Sign in with your account (not test mode) to see and link devices.</div>}
      {signedIn && <>
        {devs.length === 0 && <p className="muted small">No linked devices yet.</p>}
        {devs.map((d) => <div className="spread" key={d.id} style={{ padding: "7px 0", borderBottom: "1px solid var(--border)" }}>
          <span><strong>{d.name}</strong> <span className="muted small">{d.platform} · {d.printers.length} printer(s)</span></span>
          <span className="row"><span className={"pill " + (d.online ? "green" : "")}>{d.online ? "Online" : "Offline"}</span>
            <button type="button" className="btn small danger" onClick={async () => { if (confirm(`Disconnect ${d.name}?`)) { try { await revokeDevice(d.id); load(); } catch (e) { c.fail(e); } } }}>Disconnect</button></span>
        </div>)}
        <div className="row" style={{ marginTop: 12 }}>
          <button type="button" className="btn secondary" onClick={async () => { try { await registerThisDevice(c.settings.shopName || "This computer", navigator.platform); load(); c.flash("This computer registered."); } catch (e) { c.fail(e); } }}>Register this computer</button>
          <button type="button" className="btn" onClick={async () => { try { setPair(await createPairingCode()); } catch (e) { c.fail(e); } }}>Link new computer (QR)</button>
        </div>
        {pair && <div style={{ marginTop: 12 }}>
          {qr && <img src={qr} alt="Device pairing QR" width={180} height={180} />}
          <div className="small">On the new computer, sign in or enter this code within 10 minutes:</div>
          <code style={{ wordBreak: "break-all" }}>{pair.code}</code>
        </div>}
      </>}
  </>);
}
