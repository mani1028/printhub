import { Link } from "../Link";
import { FEATURE_POINTS, FEATURES } from "../content";

const ABOUT = [
  "PrintHub is a free desktop app for Xerox, printing, and internet shops.",
  "A customer scans the counter QR and uploads from the phone browser on shop Wi-Fi. The shop prints on the computer that already has the printer.",
  "Files stay on that computer. The website holds the account and linked devices.",
] as const;

const DETAIL: Record<(typeof FEATURES)[number][0], { text: string; image: string; alt: string }> = {
  "QR file transfer": {
    text: "Print the shop QR and keep it at the counter. The customer opens it in the phone browser, picks a PDF or photo, and sends it on the same Wi-Fi as the shop computer. The customer does not install an app or create an account.",
    image: "/hero/phone.png?v=4",
    alt: "Phone showing the PrintHub QR upload screen",
  },
  "Documents stay local": {
    text: "The uploaded file lands on the shop computer. Editing, the print queue, optional billing, and reports stay there. The account server stores the shop profile and linked devices only. Customer files are not uploaded to that server.",
    image: "/hero/computer.png?v=4",
    alt: "PrintHub print queue on the shop computer",
  },
  "Smart Ink Saver": {
    text: "Ink saver is optional and off by default. When you turn it on, it lightens heavy backgrounds and fills while protecting text, QR codes, and signatures. Savings depend on the printer, driver, and paper, so check a test print before using it on a paid job.",
    image: "/hero/printer.png?v=4",
    alt: "Shop printer with a page in the output tray",
  },
  "Document editor": {
    text: "On the shop computer you can rotate, merge, extract, and delete pages. Image-to-PDF, passport, and ID layouts are included. The original file stays unchanged, so a bad edit does not replace the customer upload.",
    image: "/hero/computer.png?v=4",
    alt: "PrintHub print queue on the shop computer",
  },
  "Multiple computers": {
    text: "The shop PC, office PC, and laptop can share one profile. Sign in on each computer, or create a short pairing code on the account page and enter it in the desktop app. Revoke a lost computer from that same page so it cannot pull new jobs.",
    image: "/hero/computer.png?v=4",
    alt: "PrintHub print queue on the shop computer",
  },
  "Internet-shop tools": {
    text: "The desktop app also covers counter work beyond the QR queue: photocopy, scan-to-PDF, lamination, binding, DTP, and a browsing timer. Pricing and billing stay optional and off by default.",
    image: "/hero/printer.png?v=4",
    alt: "Shop printer with a page in the output tray",
  },
};

export function Features() {
  return (
    <main>
      <header className="page-hero">
        <div className="page-hero-copy">
          <h1>Everything the counter needs</h1>
          <p>QR intake, local PDF tools, optional ink saver, and device pairing. Files stay on the shop computer.</p>
          <div className="hero-actions">
            <Link to="/download" className="btn">Download free</Link>
            <Link to="/how-it-works" className="btn ghost">How it works</Link>
          </div>
        </div>
        <img className="page-rise" src="/hero/computer.png?v=4" alt="PrintHub print queue on the shop computer" />
      </header>

      <section className="section">
        <h2>About PrintHub</h2>
        <article className="feature-detail">
          <img src="/hero/printer.png?v=4" alt="Shop printer with a page in the output tray" />
          <div>
            {ABOUT.map((line) => <p key={line}>{line}</p>)}
            <ul>
              <li>Free desktop app, no subscription</li>
              <li>Customer files stay on the shop PC</li>
              <li>Same shop Wi-Fi for QR upload</li>
            </ul>
          </div>
        </article>
      </section>

      <section className="section">
        <h2>Feature detail</h2>
        {FEATURES.map(([title], i) => {
          const item = DETAIL[title];
          return (
            <article className={i % 2 ? "feature-detail is-flip" : "feature-detail"} key={title}>
              <img src={item.image} alt={item.alt} />
              <div>
                <h3>{title}</h3>
                <p>{item.text}</p>
                <ul>
                  {FEATURE_POINTS[title].map((point) => <li key={point}>{point}</li>)}
                </ul>
              </div>
            </article>
          );
        })}
      </section>

      <section className="section">
        <h2>Account and computers</h2>
        <div className="split-notes">
          <article>
            <h3>One shop profile</h3>
            <p>Register with email. The website is for the account and linked computers. Printing stays in the desktop app.</p>
          </article>
          <article>
            <h3>Pair a computer</h3>
            <p>Create a short pairing code on the account page, then enter it in the desktop app on the new computer.</p>
          </article>
          <article>
            <h3>Revoke a computer</h3>
            <p>Disconnect a lost or old computer from the account page so it cannot pull new jobs.</p>
          </article>
        </div>
        <p><Link to="/register" className="text-link">Create free account</Link></p>
      </section>

      <section className="cta-band" aria-labelledby="features-cta">
        <h2 id="features-cta">Ready to put the QR on the counter?</h2>
        <p>Install the desktop app, sign in, and print the shop QR.</p>
        <Link to="/download" className="btn">Download free</Link>
      </section>
    </main>
  );
}
