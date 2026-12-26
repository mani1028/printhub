import { useState, type FormEvent } from "react";
import { Link } from "../Link";
import { CONTACT_TOPICS, validateContact, type ContactDraft, type ContactErrors } from "../contactForm";
import { apiConfigured, submitFeedback } from "../lib/api";

const EMPTY: ContactDraft = { name: "", shop: "", email: "", topic: "Install", message: "" };

export function Contact() {
  const [draft, setDraft] = useState<ContactDraft>(EMPTY);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key: keyof ContactDraft, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setError("");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = validateContact(draft);
    setErrors(next);
    const first = (Object.keys(next) as (keyof ContactDraft)[]).find((key) => next[key]);
    if (first) {
      setStatus("");
      document.getElementById("contact-" + first)?.focus();
      return;
    }
    if (!apiConfigured) {
      setError("Contact service is not configured on this build. Please try again later.");
      return;
    }
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const res = await submitFeedback({
        kind: "contact",
        topic: draft.topic,
        name: draft.name.trim(),
        email: draft.email.trim(),
        shop_name: draft.shop.trim(),
        message: draft.message.trim(),
      });
      setStatus(res.message || "Thank you — your message was sent privately.");
      setDraft(EMPTY);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send your message. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main>
      <header className="page-hero">
        <div className="page-hero-copy">
          <h1>Ask about the shop setup</h1>
          <p>Write about install, the shop account, or the printer already on the computer. Messages are sent privately and never posted publicly.</p>
        </div>
        <img className="page-rise" src="/hero/computer.png?v=4" alt="PrintHub print queue on the shop computer" />
      </header>

      <section className="section contact-layout">
        <form className="card form contact-form" onSubmit={(e) => { void submit(e); }} noValidate>
          <h2>Write a message</h2>
          <p className="contact-lead">Name, email, topic, and message are required. Shop name is optional.</p>
          <div className="contact-pair">
            <label htmlFor="contact-name">
              <span>Your name</span>
              <input id="contact-name" name="name" autoComplete="name" maxLength={80} required value={draft.name} onChange={(e) => set("name", e.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "contact-name-error" : undefined} />
              {errors.name && <span className="field-error" id="contact-name-error">{errors.name}</span>}
            </label>
            <label htmlFor="contact-shop">
              <span>Shop name <span className="contact-optional">optional</span></span>
              <input id="contact-shop" name="shop" autoComplete="organization" maxLength={80} value={draft.shop} onChange={(e) => set("shop", e.target.value)} aria-invalid={Boolean(errors.shop)} aria-describedby={errors.shop ? "contact-shop-error" : undefined} />
              {errors.shop && <span className="field-error" id="contact-shop-error">{errors.shop}</span>}
            </label>
          </div>
          <label htmlFor="contact-email">
            Email
            <input id="contact-email" name="email" type="email" autoComplete="email" maxLength={120} required value={draft.email} onChange={(e) => set("email", e.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "contact-email-error" : undefined} />
            {errors.email && <span className="field-error" id="contact-email-error">{errors.email}</span>}
          </label>
          <label htmlFor="contact-topic">
            Topic
            <select id="contact-topic" name="topic" value={draft.topic} onChange={(e) => set("topic", e.target.value)} aria-invalid={Boolean(errors.topic)} aria-describedby={errors.topic ? "contact-topic-error" : undefined}>
              {CONTACT_TOPICS.map((topic) => <option key={topic} value={topic}>{topic}</option>)}
            </select>
            {errors.topic && <span className="field-error" id="contact-topic-error">{errors.topic}</span>}
          </label>
          <label htmlFor="contact-message">
            Message
            <textarea id="contact-message" name="message" rows={6} maxLength={1200} required value={draft.message} onChange={(e) => set("message", e.target.value)} aria-invalid={Boolean(errors.message)} aria-describedby={errors.message ? "contact-message-hint contact-message-error" : "contact-message-hint"} />
            <span className="contact-hint" id="contact-message-hint">12 to 1200 characters.</span>
            {errors.message && <span className="field-error" id="contact-message-error">{errors.message}</span>}
          </label>
          <button type="submit" className="btn" disabled={busy}>{busy ? "Sending…" : "Send message"}</button>
          {error && <p className="error" role="alert">{error}</p>}
          {status && <p className="contact-status" role="status">{status}</p>}
        </form>

        <aside className="contact-side">
          <h2>Before you install</h2>
          <p>Windows 10 or 11, or macOS on Apple Silicon or Intel. The printer must already be installed on that computer.</p>
          <p>Customers scan your permanent counter QR from any phone on mobile data or Wi-Fi. Files are encrypted end-to-end straight to your shop PC and never stored in the cloud.</p>
          <h2>Other ways in</h2>
          <ul>
            <li><Link to="/download" className="text-link">Open downloads</Link></li>
                        <li><a className="text-link" href="https://github.com/mani1028/printhub" target="_blank" rel="noreferrer">Open the PrintHub repository</a></li>
          </ul>
        </aside>
      </section>
    </main>
  );
}
