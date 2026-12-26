import { Download as DownloadIcon, ShieldCheck, Sparkles } from "lucide-react";
import { LATEST_RELEASE } from "../content";

function formatDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function DownloadPage() {
  const release = LATEST_RELEASE;
  const windows = release.windows as null | { url: string; filename: string };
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
        <div className="download-grid">
          <article className="download-card">
            <h2>macOS shop PC</h2>
            <p>Apple Silicon and Intel. Uses CUPS printers already set up on the Mac.</p>
            <a className="btn" href={release.macos.url} download={release.macos.filename}>
              <DownloadIcon size={18} aria-hidden /> Download for macOS (.dmg)
            </a>
            <p className="dl-file">{release.macos.filename} · v{release.version}</p>
          </article>
          <article className="download-card">
            <h2>Windows shop PC</h2>
            <p>Windows 10 or 11. Uses printers already installed on the computer.</p>
            {windows ? (
              <a className="btn" href={windows.url} download={windows.filename}>
                <DownloadIcon size={18} aria-hidden /> Download for Windows
              </a>
            ) : (
              <>
                <span className="btn dl-soon" aria-disabled="true">Windows installer coming soon</span>
                <p className="dl-file">The Windows build is not published yet. The macOS download is available now.</p>
              </>
            )}
          </article>
        </div>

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
