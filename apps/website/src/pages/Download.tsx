import { Download as DownloadIcon } from "lucide-react";
import { Link } from "../Link";

export function DownloadPage() {
  return (
    <main>
      <header className="page-hero">
        <div className="page-hero-copy">
          <h1>Download PrintHub — free</h1>
          <p>Install the desktop app on the shop computer. The website is for the account. Printing stays on that computer.</p>
          <p>GitHub releases has no published installer yet. Open the repository and follow the README to build from source.</p>
        </div>
        <img src="/hero/computer.png?v=4" alt="PrintHub print queue on the shop computer" />
      </header>

      <section className="section">
        <div className="download-grid">
          <article className="download-card">
            <h2>Windows shop PC</h2>
            <p>Windows 10 or 11. Uses printers already installed on the computer.</p>
            <a className="btn" href="https://github.com/mani1028/printhub/releases" target="_blank" rel="noreferrer">
              <DownloadIcon size={18} aria-hidden /> Windows downloads
            </a>
            <p><a className="text-link" href="https://github.com/mani1028/printhub" target="_blank" rel="noreferrer">Build notes in the repository</a></p>
          </article>
          <article className="download-card">
            <h2>macOS shop PC</h2>
            <p>Apple Silicon and Intel. Uses CUPS printers already set up on the Mac.</p>
            <a className="btn" href="https://github.com/mani1028/printhub/releases" target="_blank" rel="noreferrer">
              <DownloadIcon size={18} aria-hidden /> macOS downloads
            </a>
            <p><a className="text-link" href="https://github.com/mani1028/printhub" target="_blank" rel="noreferrer">Build notes in the repository</a></p>
          </article>
        </div>

        <article className="plain-block">
          <h2>Customers on Android and iPhone</h2>
          <p>No app to install. Customers scan the shop QR and upload in Chrome or Safari on the same Wi-Fi. Printing and editing run only on the shop computer.</p>
        </article>

        <article className="plain-block">
          <h2>After installing</h2>
          <ol>
            <li>Create a free account or sign in.</li>
            <li>Enter shop details. Printers are detected automatically.</li>
            <li>Print the shop QR and keep it at the counter.</li>
            <li>Customers scan, upload over shop Wi-Fi, and collect with their token.</li>
          </ol>
          <p><Link to="/register" className="text-link">Create free account</Link></p>
        </article>
      </section>
    </main>
  );
}
