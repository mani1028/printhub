import {
  CheckCircle2,
  Cpu,
  Download as DownloadIcon,
  Info,
  Package,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LATEST_RELEASE } from "../content";
import { AdSlot } from "../components/AdSlot";
import { DEFAULT_APP_CONFIG, type AppRemoteConfig } from "../lib/api";

function formatDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function formatSize(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

type CompatRow = {
  os: string;
  status: "supported" | "unsupported" | "note";
  statusLabel: string;
  file: string;
  notes: string;
};

const COMPAT_ROWS: readonly CompatRow[] = [
  {
    os: "Windows 11 (64-bit & ARM64)",
    status: "supported",
    statusLabel: "Supported",
    file: "PrintHub-0.2.0-windows-x64.exe",
    notes: "Recommended for all modern PCs. Windows 11 ARM64 runs smoothly via Windows built-in emulation.",
  },
  {
    os: "Windows 10 (64-bit, version 1809+)",
    status: "supported",
    statusLabel: "Supported",
    file: "PrintHub-0.2.0-windows-x64.exe",
    notes: "Covers most Xerox and print shop PCs. Includes automatic WebView2 check.",
  },
  {
    os: "Windows 10 (32-bit / x86)",
    status: "supported",
    statusLabel: "Supported",
    file: "PrintHub-0.2.0-windows-x86.exe",
    notes: "Built for older 32-bit counter PCs running Windows 10.",
  },
  {
    os: "Windows 7 / 8 / 8.1",
    status: "unsupported",
    statusLabel: "Not supported",
    file: "—",
    notes: "Microsoft ended WebView2 runtime support for Windows 7 and 8.1. Upgrade to Windows 10 or 11 recommended.",
  },
  {
    os: "macOS 10.15 Catalina – Sequoia (Apple Silicon M1–M4)",
    status: "supported",
    statusLabel: "Supported",
    file: "PrintHub-0.2.0-macos.dmg",
    notes: "Native Apple Silicon build. Uses CUPS printers already set up on the Mac.",
  },
  {
    os: "macOS Intel (pre-2020 Macs)",
    status: "note",
    statusLabel: "Apple Silicon only",
    file: "Not yet bundled",
    notes: "Current .dmg targets Apple Silicon (M1–M4). Older Intel Macs require a dedicated Intel or Universal .dmg build.",
  },
];

type StartedFile = {
  label: string;
  url: string;
  filename: string;
  sizeBytes: number;
  sha256: string;
  kind: "dmg" | "exe";
};

export function DownloadPage({ config = DEFAULT_APP_CONFIG }: { config?: AppRemoteConfig }) {
  const release = LATEST_RELEASE;
  // Set when a visitor clicks an installer link. The browser download itself is the plain
  // <a href download> behaviour and is never delayed or intercepted.
  const [started, setStarted] = useState<StartedFile | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!started) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    panelRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
    headingRef.current?.focus({ preventScroll: true });
  }, [started]);

  const onDownloadClick = (file: StartedFile) => () => setStarted(file);

  const files = {
    win64: {
      label: "Windows 10 & 11 (64-bit)",
      url: release.windows.url,
      filename: release.windows.filename,
      sizeBytes: release.windows.sizeBytes,
      sha256: release.windows.sha256,
      kind: "exe",
    },
    win32: {
      label: "Windows 10 (32-bit)",
      url: release.windowsX86.url,
      filename: release.windowsX86.filename,
      sizeBytes: release.windowsX86.sizeBytes,
      sha256: release.windowsX86.sha256,
      kind: "exe",
    },
    mac: {
      label: "macOS (Apple Silicon)",
      url: release.macos.url,
      filename: release.macos.filename,
      sizeBytes: release.macos.sizeBytes,
      sha256: release.macos.sha256,
      kind: "dmg",
    },
  } satisfies Record<string, StartedFile>;

  return (
    <main>
      <header className="page-hero">
        <div className="page-hero-copy">
          <h1>Download PrintHub — free</h1>
          <p>Download the desktop app on your shop computer and sign up right inside the app. It is 100% free: no monthly rent and no per-print fees. Printing, files, and billing stay on your computer.</p>
          <p className="dl-version">
            Latest release: <strong>v{release.version}</strong> · {formatDate(release.releasedAt)}
          </p>
        </div>
        <img src="/hero/computer.png?v=4" alt="PrintHub print queue on the shop computer" />
      </header>

      <section className="section">
        <div className="download-grid download-grid-3">
          <article className="download-card download-card-featured">
            <div className="dl-badges">
              <span className="dl-badge dl-badge-primary">Recommended</span>
              <span className="dl-badge">64-bit · x64</span>
            </div>
            <h2>Windows 10 &amp; 11 (64-bit)</h2>
            <p>For 95% of Windows shop PCs (Windows 10 64-bit, Windows 11 64-bit, and Windows 11 ARM64). Uses printers already installed on Windows.</p>
            <a className="btn" href={release.windows.url} download={release.windows.filename} onClick={onDownloadClick(files.win64)}>
              <DownloadIcon size={18} aria-hidden /> Windows 64-bit (.exe)
            </a>
            <p className="dl-file">{release.windows.filename} · v{release.version} · {formatSize(release.windows.sizeBytes)}</p>
            <p className="dl-sha" title={release.windows.sha256}>SHA-256: {release.windows.sha256}</p>
          </article>

          <article className="download-card">
            <div className="dl-badges">
              <span className="dl-badge">Older PCs</span>
              <span className="dl-badge">32-bit · x86</span>
            </div>
            <h2>Windows 10 (32-bit)</h2>
            <p>For older Xerox and counter computers running 32-bit Windows 10. Uses printers already installed on Windows.</p>
            <a className="btn" href={release.windowsX86.url} download={release.windowsX86.filename} onClick={onDownloadClick(files.win32)}>
              <DownloadIcon size={18} aria-hidden /> Windows 32-bit (.exe)
            </a>
            <p className="dl-file">{release.windowsX86.filename} · v{release.version} · {formatSize(release.windowsX86.sizeBytes)}</p>
            <p className="dl-sha" title={release.windowsX86.sha256}>SHA-256: {release.windowsX86.sha256}</p>
          </article>

          <article className="download-card">
            <div className="dl-badges">
              <span className="dl-badge">macOS 10.15+</span>
              <span className="dl-badge">Apple Silicon · M1–M4</span>
            </div>
            <h2>macOS (Apple Silicon)</h2>
            <p>For MacBook, iMac, and Mac mini with Apple M1, M2, M3, or M4 chips. Uses CUPS printers already set up on the Mac.</p>
            <a className="btn" href={release.macos.url} download={release.macos.filename} onClick={onDownloadClick(files.mac)}>
              <DownloadIcon size={18} aria-hidden /> macOS Apple Silicon (.dmg)
            </a>
            <p className="dl-file">{release.macos.filename} · v{release.version} · {formatSize(release.macos.sizeBytes)}</p>
            <p className="dl-sha" title={release.macos.sha256}>SHA-256: {release.macos.sha256}</p>
          </article>
        </div>

        {started && (
          <section
            ref={panelRef}
            className="dl-started"
            aria-labelledby="dl-started-title"
            data-testid="download-started"
          >
            <button
              type="button"
              className="dl-started-close"
              aria-label="Close download details"
              onClick={() => setStarted(null)}
            >
              <X size={18} aria-hidden />
            </button>
            <div className="dl-started-main">
              <span className="dl-started-ico" aria-hidden>
                <CheckCircle2 size={26} />
              </span>
              <div className="dl-started-copy">
                <h2 id="dl-started-title" ref={headingRef} tabIndex={-1}>
                  Your download has started
                </h2>
                <p className="dl-started-file">
                  <strong>{started.label}</strong> · {started.filename} · v{release.version} · {formatSize(started.sizeBytes)}
                </p>
                <p className="dl-started-retry">
                  Download didn&apos;t start?{" "}
                  <a href={started.url} download={started.filename}>Click here</a>
                </p>
                <p className="dl-sha dl-started-sha" title={started.sha256}>SHA-256: {started.sha256}</p>
                <div className="dl-started-next">
                  <p className="dl-started-next-title">Next steps</p>
                  {started.kind === "dmg" ? (
                    <ol>
                      <li>Open the downloaded <code>.dmg</code> file.</li>
                      <li>Drag <strong>PrintHub</strong> into your <strong>Applications</strong> folder.</li>
                      <li>Open PrintHub from Applications and sign up inside the app.</li>
                    </ol>
                  ) : (
                    <ol>
                      <li>Open the downloaded <code>.exe</code> file (check your Downloads folder).</li>
                      <li>Follow the setup steps, then open PrintHub and sign up inside the app.</li>
                    </ol>
                  )}
                </div>
              </div>
            </div>
            <AdSlot slot="website_download" config={config} className="dl-started-ad" />
          </section>
        )}

        <section className="dl-compat-section" aria-labelledby="compat-heading">
          <div className="dl-compat-header">
            <h2 id="compat-heading">Supported OS versions &amp; which file to choose</h2>
            <p>Not sure which installer fits your counter PC? Match your Windows or macOS version in the table below.</p>
          </div>

          <div className="dl-table-wrap">
            <table className="dl-compat-table">
              <thead>
                <tr>
                  <th scope="col">Operating system</th>
                  <th scope="col">Status</th>
                  <th scope="col">Installer file</th>
                  <th scope="col">Notes</th>
                </tr>
              </thead>
              <tbody>
                {COMPAT_ROWS.map((row) => (
                  <tr key={row.os}>
                    <td className="dl-compat-os" data-label="Operating system">{row.os}</td>
                    <td data-label="Status">
                      <span className={`dl-status dl-status-${row.status}`}>
                        {row.status === "supported" && <CheckCircle2 size={15} aria-hidden />}
                        {row.status === "unsupported" && <XCircle size={15} aria-hidden />}
                        {row.status === "note" && <Info size={15} aria-hidden />}
                        {row.statusLabel}
                      </span>
                    </td>
                    <td className="dl-compat-file" data-label="Installer file">
                      {row.file.endsWith(".exe") || row.file.endsWith(".dmg") ? <code>{row.file}</code> : row.file}
                    </td>
                    <td className="dl-compat-notes" data-label="Notes">{row.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="dl-helper-grid">
            <article className="dl-helper-card">
              <h3><Cpu size={18} aria-hidden /> How to check your PC in 10 seconds</h3>
              <ul className="dl-helper-list">
                <li>
                  <strong>Windows:</strong> Open <em>Settings → System → About</em> and look at <strong>System type</strong> — choose <strong>64-bit (.exe)</strong> for <code>64-bit operating system</code>, or <strong>32-bit (.exe)</strong> for <code>32-bit operating system</code>.
                </li>
                <li>
                  <strong>macOS:</strong> Click the <strong>Apple menu (top-left) → About This Mac</strong> and check <strong>Chip</strong> — <code>Apple M1/M2/M3/M4</code> uses the Apple Silicon <code>.dmg</code> above.
                </li>
              </ul>
            </article>

            <article className="dl-helper-card">
              <h3><Package size={18} aria-hidden /> What&apos;s inside the installer?</h3>
              <ul className="dl-helper-list">
                <li>
                  <strong>Windows (<code>.exe</code>):</strong> Standard NSIS setup wizard that automatically checks for Microsoft WebView2 Runtime (installing it if needed). Updating keeps all shop settings, printers, Khata, and billing intact with zero data loss.
                </li>
                <li>
                  <strong>macOS (<code>.dmg</code>):</strong> Standard Mac disk image — open it and drag <strong>PrintHub</strong> into your <strong>Applications</strong> folder. Uses your Mac&apos;s existing CUPS printers.
                </li>
              </ul>
            </article>
          </div>
        </section>

        <article className="plain-block dl-whats-new">
          <h2><Sparkles size={18} aria-hidden /> What&apos;s new in v{release.version}</h2>
          <ul>
            {release.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
          <p className="dl-safe">
            <ShieldCheck size={18} aria-hidden />
            <span>Already using PrintHub? Updating is zero data loss — your shop settings, printers, Khata, and billing records stay safe. PrintHub also shows an update popup inside the app when a new release is available.</span>
          </p>
        </article>

        <article className="plain-block">
          <h2>Customers on Android and iPhone</h2>
          <p>No app to install. Customers scan your permanent shop QR and upload in Chrome or Safari on their phone. Printing and editing run on the shop computer, and you can manage the counter from your phone at /staff.</p>
        </article>

        <article className="plain-block">
          <h2>After installing</h2>
          <ol>
            <li>Open the Print Hub desktop app and sign up inside the app.</li>
            <li>Enter shop details. Printers are detected automatically.</li>
            <li>Print the shop QR and keep it at the counter.</li>
            <li>Customers scan, upload from anywhere, and collect with their token. Mark Paid and Done from the PC or your phone.</li>
          </ol>
          <p className="muted small">Everything — sign-up, QR setup, and printing — happens inside the desktop app. Updates keep an automatic backup of the last 5 snapshots, so your jobs, bills, and UPI ID are safe.</p>
        </article>
      </section>
    </main>
  );
}
