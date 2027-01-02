import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "../Link";

const FLOW = [
  ["Install", "Put PrintHub on the Windows or macOS computer that already has the printer. Sign in inside the app; your permanent shop link is ready.", "/hero/computer.png?v=4", "PrintHub print queue on the shop computer"],
  ["Show the QR", "Print your permanent shop QR and keep it at the counter. It never changes, even after a restart.", "/hero/phone.png?v=4", "Phone showing the PrintHub QR upload screen"],
  ["Customer uploads", "The phone browser opens the shop's upload page over the internet. The customer sends a PDF or photo, picks extras like Lamination with one tap, and watches live print progress. No app, no account.", "/hero/phone.png?v=4", "Phone showing the PrintHub QR upload screen"],
  ["Review and print", "The file arrives on the shop computer. Edit pages, choose an Ink Saver mode, then print from the PC or from your phone at /staff. Mark Paid (Cash or UPI) and Done.", "/hero/computer.png?v=4", "PrintHub print queue on the shop computer"],
  ["Collect", "The customer collects with the token. Files stay on the shop computer.", "/hero/printer.png?v=4", "Shop printer with a page in the output tray"],
] as const;

const STEP_MS = 2800;

export function HowItWorks() {
  const [active, setActive] = useState(0);
  const [fill, setFill] = useState(1);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [inView, setInView] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const playRef = useRef<HTMLDivElement>(null);
  const step = FLOW[active];
  const running = playing && inView && !hidden;
  const runKey = running ? active : -1;

  useEffect(() => {
    const el = playRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    const onHide = () => setHidden(document.hidden);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onReduce = () => { if (reduce.matches) setPlaying(false); };
    document.addEventListener("visibilitychange", onHide);
    reduce.addEventListener("change", onReduce);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onHide);
      reduce.removeEventListener("change", onReduce);
    };
  }, []);

  useEffect(() => {
    if (runKey < 0) {
      setFill(1);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const t = Math.min(1, (now - start) / STEP_MS);
      setFill(t);
      if (t < 1) frame = requestAnimationFrame(loop);
      else setActive((n) => (n + 1) % FLOW.length);
    };
    setFill(0);
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [runKey]);

  const choose = (index: number) => {
    setPlaying(false);
    setActive(index);
  };

  const onStepKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next = event.key === "Home" ? 0
      : event.key === "End" ? FLOW.length - 1
      : event.key === "ArrowDown" ? Math.min(FLOW.length - 1, index + 1)
      : Math.max(0, index - 1);
    choose(next);
    document.getElementById(`flow-step-${next}`)?.focus();
  };

  return (
    <main>
      <header className="page-hero">
        <div className="page-hero-copy">
          <h1>Scan, upload, print, collect</h1>
          <p>The customer uses any phone browser with internet. You print from the computer that already has the printer.</p>
          <div className="hero-actions">
            <Link to="/download" className="btn">Download free</Link>
          </div>
        </div>
        <img src="/hero/phone.png?v=4" alt="Phone showing the PrintHub QR upload screen" />
      </header>

      <section className="section">
        <h2>The counter flow</h2>
        <p className="flow-status" aria-live={running ? "off" : "polite"}>Step {active + 1} of {FLOW.length}: {step[0]}</p>
        <div className="flow-play" ref={playRef}>
          <div className={running ? "flow-track is-live" : "flow-track"} aria-hidden="true">
            <span style={{ transform: `scaleY(${(active + fill) / FLOW.length})` }} />
          </div>
          <ol className="flow-list flow-list-page">
            {FLOW.map(([title, detail], i) => (
              <li key={title} className={i === active ? "is-active" : i < active ? "is-done" : undefined}>
                <button
                  type="button"
                  id={`flow-step-${i}`}
                  aria-current={i === active ? "step" : undefined}
                  onClick={() => choose(i)}
                  onKeyDown={(event) => onStepKey(event, i)}
                >
                  <span>{i + 1}</span>
                  <span className="flow-step-copy">
                    <span className="flow-step-title">{title}</span>
                    <span>{detail}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <figure className="flow-visual">
            <img key={step[2] + active} className="page-rise" src={step[2]} alt={step[3]} />
          </figure>
        </div>
        <div className="flow-controls">
          <button type="button" className="btn ghost" onClick={() => setPlaying((on) => !on)}>
            {playing ? "Pause flow" : "Play flow"}
          </button>
          <button type="button" className="btn ghost" disabled={active === 0} onClick={() => choose(active - 1)}>Previous step</button>
          <button type="button" className="btn" disabled={active === FLOW.length - 1} onClick={() => choose(active + 1)}>Next step</button>
        </div>
      </section>

      <section className="section" aria-labelledby="template-flow-title">
        <h2 id="template-flow-title">Need a document? Send a template to the shop</h2>
        <div className="split-notes">
          <article>
            <h3>1. Fill in a template</h3>
            <p>Open the free templates from the shop’s page or its public shop page. Choose a document, fill in the form, and check the live preview.</p>
          </article>
          <article>
            <h3>2. Send it to the shop</h3>
            <p>Select Send to shop. The document arrives on the shop computer like any other print request, and the customer gets a token.</p>
          </article>
          <article>
            <h3>3. Ready to collect</h3>
            <p>When the shop has printed it, the customer sees a Ready to collect alert with their token. They can also choose Print again from their history later.</p>
          </article>
        </div>
        <p className="mk-new-flow-link"><Link to="/templates" className="mk-new-flow-a">Browse free document templates →</Link></p>
      </section>

      <section className="section">
        <h2>Who needs what</h2>
        <div className="split-notes">
          <article>
            <h3>Shop</h3>
            <p>A Windows or macOS computer, a printer already installed on it, and the PrintHub desktop app. Download the app and sign up inside the app.</p>
          </article>
          <article>
            <h3>Customer</h3>
            <p>A phone browser, internet, and the shop QR. No customer account.</p>
          </article>
        </div>
      </section>

      <section className="cta-band" aria-labelledby="how-cta">
        <h2 id="how-cta">Put the QR on the counter</h2>
        <p>Install the desktop app, sign in, and print the shop QR.</p>
        <Link to="/download" className="btn">Download free</Link>
      </section>
    </main>
  );
}
