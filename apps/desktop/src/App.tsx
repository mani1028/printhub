import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  type DocItem, type Job, type JobStatus, type PrintOptions, type Settings,
  defaultOptions, defaultSettings, fmtSize, newToken, quote, sha256, uid,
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

const LS = { settings: "pb.settings", docs: "pb.docs", jobs: "pb.jobs", auth: "pb.auth", email: "pb.email" };
const load = <T,>(k: string, fb: T): T => { try { const v = localStorage.getItem(k); return v ? { ...fb, ...JSON.parse(v) } : fb; } catch { return fb; } };
const loadArr = <T,>(k: string): T[] => { try { return JSON.parse(localStorage.getItem(k) ?? "[]"); } catch { return []; } };

type Page = "dashboard" | "documents" | "editor" | "queue" | "services" | "pricing" | "printers" | "settings" | "tools";
const MAIN_NAV: { id: Page; label: string; icon: string }[] = [
  { id: "dashboard", label: "Counter", icon: "⌂" },
  { id: "queue", label: "Print list", icon: "☰" },
  { id: "documents", label: "Files", icon: "▤" },
  { id: "tools", label: "More", icon: "⋯" },
  { id: "settings", label: "Settings", icon: "⚙" },
];
const PAGE_TITLES: Record<Page, string> = {
  dashboard: "Counter", queue: "Print list", documents: "Files", tools: "More", settings: "Settings",
  editor: "Edit PDF", services: "Shop services", pricing: "Billing", printers: "Printers",
};
const TOOL_PAGES: Page[] = ["editor", "services", "printers", "pricing"];
const STATUS: Record<JobStatus, { label: string; cls: string }> = {
  received: { label: "New", cls: "blue" }, approved: { label: "Approved", cls: "blue" },
  printing: { label: "Printing", cls: "amber" }, ready: { label: "Ready", cls: "green" },
  collected: { label: "Done", cls: "" }, failed: { label: "Failed", cls: "red" }, cancelled: { label: "Cancelled", cls: "red" },
};

export default function App() {
  const [authed, setAuthed] = useState(() => localStorage.getItem(LS.auth) === "1");
  const [email, setEmail] = useState(() => localStorage.getItem(LS.email) ?? "");
  const [settings, setSettings] = useState<Settings>(() => load(LS.settings, defaultSettings));
  const [docs, setDocs] = useState<DocItem[]>(() => loadArr(LS.docs));
  const [jobs, setJobs] = useState<Job[]>(() => loadArr(LS.jobs));
  const [page, setPage] = useState<Page>("dashboard");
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
    if (page === "pricing" && !settings.pricingEnabled) setPage("settings");
  }, [authed, settings.shopName, settings.pricingEnabled, page]);

  const pageTitle = PAGE_TITLES[page] ?? "PrintHub";
  const navActive = (id: Page) => page === id || (id === "tools" && TOOL_PAGES.includes(page));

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
  function queueDoc(doc: DocItem) {
    const job: Job = { id: uid(), token: newToken(), title: doc.name, kind: "print", docId: doc.id, status: "received", options: doc.options, pages: doc.pages, amount: quote(settings, doc.pages, doc.options), createdAt: Date.now() };
    setJobs((j) => [job, ...j]); setPage("queue"); flash(`Queued as ${job.token}.`);
  }
  const setJob = (id: string, status: JobStatus) => setJobs((j) => j.map((x) => x.id === id ? { ...x, status } : x));

  if (!authed) return <Auth onDone={(em) => { setAuthed(true); setEmail(em); localStorage.setItem(LS.auth, "1"); localStorage.setItem(LS.email, em); }} />;
  if (!settings.shopName) return <ShopSetup settings={settings} patch={patch} />;

  const today = jobs.filter((j) => new Date(j.createdAt).toDateString() === new Date().toDateString());
  const ctx = { settings, patch, docs, setDocs, jobs, setJobs, addFiles, addBytes, queueDoc, setJob, flash, fail, setPage, email };

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Main navigation">
        <div className="brand">PrintHub</div>
        <div className="brandsub">Free for Xerox shops</div>
        {MAIN_NAV.map((n) => (
          <button key={n.id} type="button" className={"navbtn" + (navActive(n.id) ? " on" : "")} onClick={() => setPage(n.id)}>
            <span aria-hidden>{n.icon}</span><span className="lbl">{n.label}</span>
          </button>
        ))}
        <div className="sidefoot">{settings.shopName}<br /><span className="small">Files stay on this PC</span></div>
      </aside>
      <main className="main">
        <div className="mobile-top">{pageTitle}</div>
        {msg && <div className="toast ok" role="status">{msg}</div>}
        {err && <div className="toast error" role="alert">{err}</div>}
        {!inTauri && <div className="browser-hint">Preview mode — install the desktop app for customer QR and real printing.</div>}
        {page === "dashboard" && <Dashboard {...ctx} today={today} />}
        {page === "documents" && <Documents {...ctx} />}
        {page === "tools" && <ToolsHub c={ctx} />}
        {page === "editor" && <Editor {...ctx} />}
        {page === "queue" && <Queue {...ctx} />}
        {page === "services" && <Services {...ctx} />}
        {page === "pricing" && <Pricing {...ctx} />}
        {page === "printers" && <Printers {...ctx} />}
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
  queueDoc: (d: DocItem) => void; setJob: (id: string, s: JobStatus) => void;
  flash: (m: string) => void; fail: (e: unknown) => void; setPage: (p: Page) => void; email: string;
};
const Head = ({ title, sub }: { title: string; sub: string }) => (
  <div className="pagehead"><h1>{title}</h1><div className="muted">{sub}</div></div>
);
const Toggle = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <label className="switch" aria-label={label}><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} /><span /></label>
);

function Auth({ onDone }: { onDone: (email: string) => void }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState(""); const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(""); try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); } };
  return (
    <div className="authwrap"><div className="card authcard">
      <h1>PrintHub</h1>
      <p className="muted">Free for printing and internet shops. Sign in once, then work offline. Customer files stay on this computer only.</p>
      {!apiConfigured && <div className="notice" style={{ marginBottom: 14 }}><strong>API not set.</strong> Add <code>VITE_API_URL</code> in <code>.env</code> (see README), or use <strong>Local test mode</strong> below to explore the UI.</div>}
      {err && <div className="error" style={{ marginBottom: 12 }}>{err}</div>}
      <div className="field"><label>Email</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@shop.com" /></div>
      <div className="field"><label>Password</label><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••" /></div>
      {mode === "in" && <button className="btn" style={{ width: "100%" }} disabled={busy || !apiConfigured} onClick={() => run(async () => { const u = await apiLogin(email, pw); onDone(u.identities[0]?.email ?? email); })}>Sign in</button>}
      {mode === "up" && <button className="btn" style={{ width: "100%" }} disabled={busy || !apiConfigured} onClick={() => run(async () => { const u = await apiRegister(email, pw); onDone(u.identities[0]?.email ?? email); })}>Create free account</button>}
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn small secondary" onClick={() => setMode(mode === "up" ? "in" : "up")}>{mode === "up" ? "Already have an account" : "Create account"}</button>
      </div>
      <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "18px 0" }} />
      <button className="btn secondary" style={{ width: "100%" }} onClick={() => onDone("test-mode@local")}>Continue in local test mode</button>
      <p className="small muted">No server needed. For real use, create a free account when the API is running.</p>
    </div></div>
  );
}

function ShopSetup({ settings, patch }: { settings: Settings; patch: (p: Partial<Settings>) => void }) {
  const [f, setF] = useState({ shopName: "", ownerName: "", phone: "", address: "" });
  return (
    <div className="authwrap"><div className="card authcard">
      <h1>Set up your shop</h1><p className="muted">One minute. Printers are detected automatically in the next step. Everything is free.</p>
      <div className="field"><label>Shop name *</label>
        <input value={f.shopName} onChange={(e) => setF({ ...f, shopName: e.target.value })} placeholder="e.g. Sri Sai Xerox, Warangal" autoFocus /></div>
      {(["ownerName", "phone", "address"] as const).map((k) => (
        <div className="field" key={k}><label>{{ ownerName: "Owner name", phone: "Mobile", address: "Address (optional)" }[k]}</label>
          <input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} placeholder={k === "phone" ? "10-digit mobile" : ""} /></div>
      ))}
      <button className="btn" style={{ width: "100%" }} disabled={!f.shopName.trim()} onClick={() => patch({ ...settings, ...f })}>Start using PrintHub — free</button>
    </div></div>
  );
}

function CounterQr({ c }: { c: Ctx }) {
  const s = c.settings;
  const [srv, setSrv] = useState<ServerStatus | null>(null);
  const [qr, setQr] = useState("");
  useEffect(() => { if (inTauri) serverStatus().then(setSrv).catch(() => {}); }, []);
  useEffect(() => { if (srv?.url) QRCode.toDataURL(srv.url, { width: 200, margin: 1 }).then(setQr).catch(() => {}); }, [srv?.url]);
  async function toggle() {
    if (!inTauri) { c.flash("Install the desktop app to turn on customer QR uploads."); return; }
    try {
      if (srv?.running) { setSrv(await stopServer()); c.flash("Customer QR stopped."); }
      else {
        const st = await startServer({ port: s.serverPort, token: s.serverToken, shopName: s.shopName, pricingEnabled: s.pricingEnabled, bwRate: s.bwRate, colourRate: s.colourRate, minimumOrder: s.minimumOrder });
        setSrv(st); c.flash("Customer QR is on — print the code for your counter.");
      }
    } catch (e) { c.fail(e); }
  }
  return (
    <div className="hero-card">
      <div className="spread">
        <div>
          <h2 style={{ margin: 0 }}>Customer QR</h2>
          <p className="small muted" style={{ margin: "6px 0 0" }}>Phone on same Wi‑Fi · no app for customer</p>
        </div>
        <span className={"pill " + (srv?.running ? "green" : "")}>{srv?.running ? "ON" : "OFF"}</span>
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <button type="button" className="btn big" onClick={toggle}>{srv?.running ? "Stop QR" : "Start customer QR"}</button>
        <button type="button" className="btn secondary" onClick={() => c.setPage("settings")}>Setup help</button>
      </div>
      {srv?.running && qr && (
        <div className="qr-row">
          <img src={qr} alt="Customer scan QR" width={180} height={180} />
          <p className="small muted">Stick this near the counter. Customer scans → uploads → you see token in Print list.</p>
        </div>
      )}
    </div>
  );
}

function ToolsHub({ c }: { c: Ctx }) {
  const items: { page: Page; title: string; desc: string }[] = [
    { page: "editor", title: "Edit PDF", desc: "Rotate, merge, passport sheet, compress" },
    { page: "printers", title: "Printers", desc: "See printers on this computer" },
    { page: "services", title: "Shop services", desc: "Photocopy, scan, lamination, browsing timer" },
  ];
  if (c.settings.pricingEnabled) items.push({ page: "pricing", title: "Billing & rates", desc: "₹ per page and daily totals" });
  return (<>
    <Head title="More tools" sub="Optional — most shops only need Counter, Print list, and Files." />
    <div className="grid tool-grid">
      {items.map((t) => (
        <button key={t.page} type="button" className="card tool-card" onClick={() => c.setPage(t.page)}>
          <strong>{t.title}</strong>
          <span className="small muted">{t.desc}</span>
        </button>
      ))}
    </div>
    <button type="button" className="btn secondary" style={{ marginTop: 16 }} onClick={() => c.setPage("dashboard")}>← Back to Counter</button>
  </>);
}

function Dashboard(c: Ctx & { today: Job[] }) {
  const pending = c.jobs.filter((j) => ["received", "approved", "printing", "ready"].includes(j.status));
  const needAction = c.jobs.filter((j) => ["received", "approved", "printing"].includes(j.status));
  return (<>
    <Head title={c.settings.shopName} sub="Today at the counter" />
    <div className="stat-row">
      <div className="stat-chip"><span className="stat-num">{c.today.length}</span><span className="small muted">Today</span></div>
      <div className="stat-chip"><span className="stat-num">{needAction.length}</span><span className="small muted">To do</span></div>
      <div className="stat-chip"><span className="stat-num">{c.docs.length}</span><span className="small muted">Files</span></div>
    </div>
    <CounterQr c={c} />
  {pending.length === 0 ? (
      <div className="card empty-steps">
        <h2 style={{ marginTop: 0 }}>How it works</h2>
        <ol className="steps-list">
          <li><strong>Start customer QR</strong> above (desktop app).</li>
          <li>Customer scans and sends the file from their phone.</li>
          <li>Open <button type="button" className="linkish" onClick={() => c.setPage("queue")}>Print list</button> → Approve → Print → Ready.</li>
        </ol>
        <button type="button" className="btn secondary" onClick={() => c.setPage("documents")}>Or add a file from this PC</button>
      </div>
    ) : (
      <div className="card">
        <div className="spread"><h2 style={{ margin: 0 }}>Active jobs</h2>
          <button type="button" className="btn small" onClick={() => c.setPage("queue")}>Open print list</button></div>
        <div style={{ marginTop: 12 }}>
          {pending.slice(0, 6).map((j) => (
            <div className="job-card" key={j.id}>
              <div className="spread">
                <strong className="token-sm">{j.token}</strong>
                <span className={"pill " + STATUS[j.status].cls}>{STATUS[j.status].label}</span>
              </div>
              <div className="small">{j.title}</div>
            </div>
          ))}
        </div>
      </div>
    )}
  </>);
}

function OptionsEditor({ o, onChange, pricing }: { o: PrintOptions; onChange: (o: PrintOptions) => void; pricing: boolean }) {
  return (<div className="grid" style={{ gap: 10 }}>
    <div><label>Colour {pricing ? "" : ""}</label><div className="seg">
      <button className={o.colour === "bw" ? "on" : ""} onClick={() => onChange({ ...o, colour: "bw" })}>Black & white</button>
      <button className={o.colour === "colour" ? "on" : ""} onClick={() => onChange({ ...o, colour: "colour" })}>Colour</button></div></div>
    <div><label>Sides</label><div className="seg">
      <button className={o.sides === "single" ? "on" : ""} onClick={() => onChange({ ...o, sides: "single" })}>Single-sided</button>
      <button className={o.sides === "double" ? "on" : ""} onClick={() => onChange({ ...o, sides: "double" })}>Double-sided</button></div></div>
    <div className="grid" style={{ gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
      <div><label>Copies</label><input type="number" min={1} max={200} value={o.copies} onChange={(e) => onChange({ ...o, copies: Math.max(1, Number(e.target.value) || 1) })} /></div>
      <div><label>Paper</label><select value={o.paper} onChange={(e) => onChange({ ...o, paper: e.target.value as PrintOptions["paper"] })}>
        {["A4", "A3", "A5", "Legal"].map((p) => <option key={p}>{p}</option>)}</select></div>
      <div><label>Pages (blank = all)</label><input value={o.pageRange} placeholder="1-5, 8" onChange={(e) => onChange({ ...o, pageRange: e.target.value })} /></div>
    </div>
  </div>);
}

function Documents(c: Ctx) {
  const [sel, setSel] = useState<string>(""); const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const doc = c.docs.find((d) => d.id === sel) ?? c.docs[0];
  return (<>
    <Head title="Files" sub="From customer QR or from this PC. Everything stays on this computer." />
    <div className={"drop" + (over ? " over" : "")} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); c.addFiles(e.dataTransfer.files); }}>
      <strong>Drop PDF / JPG / PNG here</strong><div className="muted small">or</div>
      <button className="btn" onClick={() => input.current?.click()}>Choose files</button>
      <input ref={input} type="file" multiple accept=".pdf,.jpg,.jpeg,.png" hidden onChange={(e) => e.target.files && c.addFiles(e.target.files)} />
      <div className="small muted" style={{ marginTop: 8 }}>Max 25 MB per file · auto-cleanup after {c.settings.retentionDays} day(s) · duplicates detected by hash</div>
    </div>
    <div className="grid doc-split" style={{ marginTop: 16, alignItems: "start" }}>
      <div className="card"><h2>Workspace ({c.docs.length})</h2>
        {c.docs.length === 0 && <p className="muted">No documents yet.</p>}
        <table><thead><tr><th>File</th><th>Pages</th><th>Size</th><th>Source</th><th></th></tr></thead><tbody>
          {c.docs.map((d) => <tr key={d.id} onClick={() => setSel(d.id)} style={{ cursor: "pointer", background: doc?.id === d.id ? "#f2f7fc" : undefined }}>
            <td><strong>{d.name}</strong>{d.duplicate && <> <span className="pill amber">duplicate</span></>}<div className="small muted">{new Date(d.createdAt).toLocaleString()}</div></td>
            <td className="num">{d.pages}</td><td className="num">{fmtSize(d.size)}</td><td>{d.source}</td>
            <td><button className="btn small danger" onClick={(e) => { e.stopPropagation(); c.setDocs((x) => x.filter((y) => y.id !== d.id)); }}>Delete</button></td></tr>)}
        </tbody></table>
      </div>
      {doc && <div className="card"><h2>{doc.name}</h2>
        {doc.mime.startsWith("image") ? <img className="preview" src={doc.dataUrl} alt={doc.name} />
          : <iframe className="preview" src={doc.dataUrl} title={doc.name} />}
        <div style={{ marginTop: 14 }}><OptionsEditor o={doc.options} pricing={c.settings.pricingEnabled}
          onChange={(o) => c.setDocs((x) => x.map((y) => y.id === doc.id ? { ...y, options: o } : y))} /></div>
        {c.settings.pricingEnabled && <p><strong>Price: ₹{quote(c.settings, doc.pages, doc.options)}</strong> <span className="muted small">({doc.pages} pages)</span></p>}
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn" onClick={() => c.queueDoc(doc)}>Send to print queue</button>
          <button className="btn secondary" onClick={() => pdf.download(doc.dataUrl, doc.name)}>Download / export</button>
          <button className="btn secondary" onClick={() => c.setPage("editor")}>Open in editor</button>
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
    <Head title="Document Editor" sub="Edit inside the app. Original stays unchanged; export only when needed." />
    {c.docs.length === 0 && <div className="notice">Add a document first (Documents tab), then edit it here.</div>}
    {doc && <div className="grid two" style={{ alignItems: "start" }}>
      <div className="card"><h2>Document</h2>
        <div className="field"><label>Select document</label>
          <select value={doc.id} onChange={(e) => setSel(e.target.value)}>{c.docs.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.pages} pages)</option>)}</select></div>
        {doc.mime.startsWith("image") ? <img className="preview" src={doc.dataUrl} alt={doc.name} /> : <iframe className="preview" src={doc.dataUrl} title={doc.name} />}
        <div className="field" style={{ marginTop: 12 }}><label>Page range for tools (blank = all, example 1-5, 8)</label>
          <input value={range} onChange={(e) => setRange(e.target.value)} placeholder="All pages" /></div>
      </div>
      <div className="card"><h2>Tools</h2>
        <div className="grid" style={{ gap: 9 }}>
          <button className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}-rotated.pdf`, await pdf.rotatePdf(doc.dataUrl, range)))}>Rotate pages 90°</button>
          <button className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}-trimmed.pdf`, await pdf.deletePages(doc.dataUrl, range || "1")))}>Delete selected pages</button>
          <button className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}-extract.pdf`, await pdf.extractPages(doc.dataUrl, range)))}>Extract / split pages</button>
          <button className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}-compressed.pdf`, await pdf.compressPdf(doc.dataUrl)))}>Compress PDF (basic)</button>
          {doc.mime.startsWith("image") && <>
            <button className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}.pdf`, await pdf.imageToPdf(doc.dataUrl)))}>Image to PDF (A4)</button>
            <button className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}-passport.pdf`, await pdf.passportSheet(doc.dataUrl)))}>Passport photo sheet (8 copies)</button>
            <button className="btn secondary" disabled={busy} onClick={() => run(async () => c.addBytes(`${base(doc.name)}-idcard.pdf`, await pdf.idCardSheet(doc.dataUrl)))}>ID card layout (front + back)</button>
          </>}
        </div>
        <h3 style={{ marginTop: 20 }}>Merge PDFs</h3>
        {pdfs.map((d) => <label key={d.id} className="row" style={{ fontWeight: 400, color: "var(--text)", marginBottom: 6 }}>
          <input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={mergeSel.includes(d.id)}
            onChange={(e) => setMergeSel(e.target.checked ? [...mergeSel, d.id] : mergeSel.filter((x) => x !== d.id))} /> {d.name}</label>)}
        <button className="btn" disabled={busy || mergeSel.length < 2}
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
function InkSaverPanel({ c, doc }: { c: Ctx; doc: DocItem }) {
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
    <details className="card" style={{ marginTop: 16 }}>
      <summary style={{ cursor: "pointer", fontWeight: 700, color: "var(--navy)" }}>
        Ink saver (optional) <span className="muted small" style={{ fontWeight: 400 }}>— reduce background/colour ink, text preserved. Off unless you use it.</span>
      </summary>
      <div style={{ marginTop: 14 }}>
        {!isPdf && <p className="muted small">Select a PDF document above to use ink saver.</p>}
        {isPdf && <>
          <div className="field"><label>Mode</label>
            <select value={mode} onChange={(e) => { setMode(e.target.value as InkMode); setPrev(null); }}>
              {INK_MODES.map((m) => <option key={m.id} value={m.id}>{m.label} — {m.hint}</option>)}
            </select></div>
          {mode === "custom" && <div className="field"><label>Strength: {strength}%</label>
            <input type="range" min={5} max={100} value={strength} onChange={(e) => setStrength(Number(e.target.value))} /></div>}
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
            <button className="btn secondary" disabled={busy || noChange} onClick={doPreview}>{busy ? "Working…" : "Preview original vs optimized"}</button>
            <button className="btn" disabled={busy || noChange} onClick={doApply}>Apply — save ink-saver copy</button>
            {prev && <button className="btn secondary" disabled={busy} onClick={() => setPrev(null)}>Discard preview</button>}
          </div>
          {prev && <>
            <div className="grid two" style={{ marginTop: 14, alignItems: "start" }}>
              <div><label>Original (page 1)</label><img className="preview" src={prev.originalUrl} alt="Original page 1" /></div>
              <div><label>Optimized (page 1)</label><img className="preview" src={prev.optimizedUrl} alt="Optimized page 1" /></div>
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
      {j.status === "approved" && <button type="button" className="btn small" onClick={() => doPrint(j)}>Print</button>}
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
      <div style={{ minWidth: 240, flex: 1 }}><label>Printer (blank = default)</label>
        <input value={printer} onChange={(e) => setPrinter(e.target.value)} placeholder="Default printer" /></div>
      <button className="btn secondary" onClick={() => c.setPage("printers")}>Detect printers</button>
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

function Services(c: Ctx) {
  const [qty, setQty] = useState<Record<string, number>>({});
  const [timerOn, setTimerOn] = useState(false); const [secs, setSecs] = useState(0);
  useEffect(() => { if (!timerOn) return; const t = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(t); }, [timerOn]);
  const mmss = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  function addJob(sid: string) {
    const s = c.settings.services.find((x) => x.id === sid)!;
    const q = Math.max(1, qty[sid] ?? 1);
    const job: Job = { id: uid(), token: newToken(), title: `${s.name} × ${q}`, kind: "service", serviceId: sid, status: "received", pages: q, amount: c.settings.pricingEnabled ? s.price * q : 0, createdAt: Date.now() };
    c.setJobs((j) => [job, ...j]); c.flash(`${s.name} job ${job.token} added to queue.`);
  }
  return (<>
    <Head title="Internet Shop Services" sub="Optional modules for cyber café / internet centre work. Enable only what your shop offers." />
    <div className="grid two">
      {c.settings.services.map((s) => (
        <div className="card" key={s.id}>
          <div className="spread"><h3>{s.name}</h3>
            <Toggle label={s.name} on={s.enabled} onChange={(v) => c.patch({ services: c.settings.services.map((x) => x.id === s.id ? { ...x, enabled: v } : x) })} /></div>
          <p className="muted small">{s.hint}{c.settings.pricingEnabled ? ` · ₹${s.price} / ${s.unit}` : ""}</p>
          {s.id === "browsing" && s.enabled && <div style={{ margin: "10px 0" }}>
            <div className="timer">{mmss}</div>
            <div className="row">
              <button className="btn small" onClick={() => setTimerOn(!timerOn)}>{timerOn ? "Pause" : secs ? "Resume" : "Start session"}</button>
              <button className="btn small secondary" disabled={!secs} onClick={() => { setQty({ ...qty, browsing: Math.max(1, Math.ceil(secs / 1800)) }); setTimerOn(false); }}>Stop & bill ({Math.max(1, Math.ceil(secs / 1800))} × 30 min)</button>
              <button className="btn small secondary" onClick={() => { setSecs(0); setTimerOn(false); }}>Reset</button>
            </div></div>}
          {s.enabled && <div className="row">
            <div style={{ width: 110 }}><label>Qty ({s.unit})</label>
              <input type="number" min={1} value={qty[s.id] ?? 1} onChange={(e) => setQty({ ...qty, [s.id]: Math.max(1, Number(e.target.value) || 1) })} /></div>
            <button className="btn" onClick={() => addJob(s.id)}>New job</button>
            {c.settings.pricingEnabled && <strong>₹{s.price * Math.max(1, qty[s.id] ?? 1)}</strong>}
          </div>}
        </div>
      ))}
    </div>
  </>);
}

function Pricing(c: Ctx) {
  const s = c.settings;
  const num = (k: "bwRate" | "colourRate" | "bwDuplexRate" | "colourDuplexRate" | "minimumOrder", label: string) => (
    <div className="field"><label>{label}</label>
      <input type="number" min={0} step="0.5" value={s[k]} onChange={(e) => c.patch({ [k]: Number(e.target.value) || 0 })} /></div>
  );
  const today = c.jobs.filter((j) => new Date(j.createdAt).toDateString() === new Date().toDateString() && j.status !== "cancelled");
  const month = c.jobs.filter((j) => { const d = new Date(j.createdAt), n = new Date(); return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear() && j.status !== "cancelled"; });
  return (<>
    <Head title="Pricing & Billing" sub="Optional. Start without pricing — turn it on only if your shop wants in-app rates and billing." />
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
          {s.services.map((sv) => <div className="field" key={sv.id}><label>{sv.name} / {sv.unit}</label>
            <input type="number" min={0} value={sv.price} onChange={(e) => c.patch({ services: s.services.map((x) => x.id === sv.id ? { ...x, price: Number(e.target.value) || 0 } : x) })} /></div>)}
        </div>
      </div>
      <div className="grid kpis" style={{ marginTop: 16 }}>
        <div className="card"><div className="muted small">Today</div><div className="token">₹{today.reduce((a, j) => a + j.amount, 0)}</div><div className="small muted">{today.length} jobs</div></div>
        <div className="card"><div className="muted small">This month</div><div className="token">₹{month.reduce((a, j) => a + j.amount, 0)}</div><div className="small muted">{month.length} jobs</div></div>
      </div>
    </>}
  </>);
}

function Printers(c: Ctx) {
  const [list, setList] = useState<PrinterInfo[]>([]); const [busy, setBusy] = useState(false);
  async function detect() {
    setBusy(true);
    try { const p = await listPrinters(); setList(p); c.flash(p.length ? `${p.length} printer(s) detected.` : "No printers found. Check the printer is on and connected."); }
    catch (e) { c.fail(e); setList([{ name: "Sample LaserJet (browser review only)", status: "simulated", is_default: true }, { name: "Sample Colour InkTank (browser review only)", status: "simulated", is_default: false }]); }
    finally { setBusy(false); }
  }
  useEffect(() => { detect(); /* eslint-disable-next-line */ }, []);
  return (<>
    <Head title="Printers" sub="Detected from this computer (Windows spooler / macOS CUPS). Existing printers only — no new hardware." />
    <div className="card">
      <div className="spread"><h2 style={{ margin: 0 }}>Connected printers</h2>
        <button className="btn secondary" disabled={busy} onClick={detect}>{busy ? "Detecting…" : "Detect again"}</button></div>
      {!inTauri && <div className="notice" style={{ margin: "12px 0" }}>Browser review mode — showing samples. Real detection runs in the installed Windows/macOS app.</div>}
      <table><thead><tr><th>Name</th><th>Status</th><th>Default</th></tr></thead><tbody>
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
  const [srv, setSrv] = useState<ServerStatus | null>(null);
  const [qr, setQr] = useState("");
  useEffect(() => { if (inTauri) serverStatus().then(setSrv).catch(() => {}); }, []);
  useEffect(() => { if (srv?.url) QRCode.toDataURL(srv.url, { width: 260, margin: 1 }).then(setQr).catch(() => {}); }, [srv?.url]);
  async function toggleServer() {
    if (!inTauri) { c.flash("Install the desktop app to start the customer QR server."); return; }
    try {
      if (srv?.running) { setSrv(await stopServer()); c.flash("Customer QR stopped."); }
      else {
        const st = await startServer({ port: s.serverPort, token: s.serverToken, shopName: s.shopName, pricingEnabled: s.pricingEnabled, bwRate: s.bwRate, colourRate: s.colourRate, minimumOrder: s.minimumOrder });
        setSrv(st); c.flash("Customer QR is on — print the code for your counter.");
      }
    } catch (e) { c.fail(e); }
  }
  const field = (k: "shopName" | "ownerName" | "phone" | "address", label: string) => (
    <div className="field"><label>{label}</label><input value={s[k]} onChange={(e) => c.patch({ [k]: e.target.value })} /></div>
  );
  return (<>
    <Head title="Settings" sub="Shop profile, QR upload server, pricing, retention and account." />
    <div className="grid two" style={{ alignItems: "start" }}>
      <div className="card"><h2>Shop profile</h2>{field("shopName", "Shop name")}{field("ownerName", "Owner")}{field("phone", "Mobile")}{field("address", "Address")}
        <h2 style={{ marginTop: 18 }}>Pricing</h2>
        <div className="spread"><span>Enable pricing & billing</span>
          <Toggle label="Pricing" on={s.pricingEnabled} onChange={(v) => c.patch({ pricingEnabled: v })} /></div>
        <div className="field" style={{ marginTop: 14 }}><label>Auto-delete documents after (days)</label>
          <input type="number" min={0} value={s.retentionDays} onChange={(e) => c.patch({ retentionDays: Math.max(0, Number(e.target.value) || 0) })} /></div>
      </div>
      <div className="card"><h2>Customer QR upload (shop Wi-Fi)</h2>
        <p className="small muted">Customers scan the QR on your counter, upload from their phone over the same Wi-Fi — no login, file comes directly to this computer, never to the cloud.</p>
        {!inTauri && <div className="notice">Browser review mode: the local server runs only in the installed desktop app.</div>}
        <div className="field"><label>Port</label><input type="number" value={s.serverPort} onChange={(e) => c.patch({ serverPort: Number(e.target.value) || 8791 })} /></div>
        <div className="row">
          <button className="btn" disabled={!inTauri} onClick={toggleServer}>{srv?.running ? "Stop server" : "Start QR server"}</button>
          <button className="btn secondary" onClick={() => c.patch({ serverToken: Math.random().toString(36).slice(2, 10) })}>New QR token</button>
        </div>
        {srv?.running && <div style={{ marginTop: 14 }}>
          <div className="pill green">Running</div> <span className="small">{srv.url}</span>
          {qr && <div><img src={qr} alt="Shop QR code" width={220} height={220} /></div>}
          <p className="small muted">Print this QR for the counter. If the computer's IP address changes, the QR breaks — set a DHCP reservation/static IP, or reprint after restarting the server.</p>
        </div>}
        <h3 style={{ marginTop: 16 }}>Setup checklist</h3>
        <ul className="small muted" style={{ paddingLeft: 18, margin: 0 }}>
          <li>Phone and this computer on the same Wi-Fi network</li>
          <li>Router AP/client isolation OFF (or use PC hotspot)</li>
          <li>Allow PrintHub in Windows Firewall / macOS firewall prompt</li>
          <li>Static IP / DHCP reservation for this computer</li>
        </ul>
      </div>
      <MyDevices c={c} />
      <div className="card"><h2>Account</h2>
        <p className="small muted">Signed in as <strong>{c.email || "local test mode"}</strong>. Free account; works offline after first login. Server holds account + linked-device registration only.</p>
        <div className="row">
          <button className="btn secondary" onClick={c.onSignOut}>Sign out</button>
          <button className="btn danger" onClick={async () => { if (confirm("Delete your account? Local documents stay on this computer.")) { try { await deleteAccount(); c.onSignOut(); } catch (e) { c.fail(e); } } }}>Delete account</button>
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

function MyDevices({ c }: { c: Ctx }) {
  const [devs, setDevs] = useState<DeviceInfo[]>([]);
  const [pair, setPair] = useState<{ code: string; qr_payload: string } | null>(null);
  const [qr, setQr] = useState("");
  const signedIn = apiConfigured && Boolean(storedProfile());
  const load = () => { if (signedIn) listDevices().then(setDevs).catch((e) => c.fail(e)); };
  useEffect(load, []);
  useEffect(() => { if (pair) QRCode.toDataURL(pair.qr_payload, { width: 200, margin: 1 }).then(setQr).catch(() => {}); }, [pair]);
  return (
    <div className="card"><h2>My Devices</h2>
      <p className="small muted">One account, many computers. Link a new computer with a pairing QR (like WhatsApp linked devices) — documents stay on each computer.</p>
      {!signedIn && <div className="notice">Sign in with your account (not test mode) to see and link devices.</div>}
      {signedIn && <>
        {devs.length === 0 && <p className="muted small">No linked devices yet.</p>}
        {devs.map((d) => <div className="spread" key={d.id} style={{ padding: "7px 0", borderBottom: "1px solid var(--line)" }}>
          <span><strong>{d.name}</strong> <span className="muted small">{d.platform} · {d.printers.length} printer(s)</span></span>
          <span className="row"><span className={"pill " + (d.online ? "green" : "")}>{d.online ? "Online" : "Offline"}</span>
            <button className="btn small danger" onClick={async () => { if (confirm(`Disconnect ${d.name}?`)) { try { await revokeDevice(d.id); load(); } catch (e) { c.fail(e); } } }}>Disconnect</button></span>
        </div>)}
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn secondary" onClick={async () => { try { await registerThisDevice(c.settings.shopName || "This computer", navigator.platform); load(); c.flash("This computer registered."); } catch (e) { c.fail(e); } }}>Register this computer</button>
          <button className="btn" onClick={async () => { try { setPair(await createPairingCode()); } catch (e) { c.fail(e); } }}>Link new computer (QR)</button>
        </div>
        {pair && <div style={{ marginTop: 12 }}>
          {qr && <img src={qr} alt="Device pairing QR" width={180} height={180} />}
          <div className="small">On the new computer, sign in or enter this code within 10 minutes:</div>
          <code style={{ wordBreak: "break-all" }}>{pair.code}</code>
        </div>}
      </>}
    </div>
  );
}
