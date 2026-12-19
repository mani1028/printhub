import { useState, type FormEvent } from "react";
import { Link } from "../Link";
import { CONTACT_TOPICS, contactIssueUrl, validateContact, type ContactDraft, type ContactErrors } from "../contactForm";

const EMPTY: ContactDraft = { name: "", shop: "", email: "", topic: "Install", message: "" };

export function Contact() {
  const [draft, setDraft] = useState<ContactDraft>(EMPTY);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [issueUrl, setIssueUrl] = useState("");
  const [status, setStatus] = useState("");

  const set = (key: keyof ContactDraft, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = validateContact(draft);
    setErrors(next);
    const first = (Object.keys(next) as (keyof ContactDraft)[]).find((key) => next[key]);
    if (first) {
      setStatus("");
      setIssueUrl("");
      document.getElementById(`contact-${first}`)?.focus();
      return;
    }
    const url = contactIssueUrl(draft);
    setIssueUrl(url);
    const opened = window.open(url, "_blank");
    if (opened) opened.opener = null;
    setStatus("Finish sending on GitHub. This site has no mail inbox, so the form opens a new issue with your message.");
  };

  return (
    <main>
      <header className="page-hero">
        <div className="page-hero-copy">
          <h1>Send a message about the shop setup</h1>
          <p>PrintHub has no mail inbox on this site. The form checks your note, then opens a GitHub issue with the same text.</p>
        </div>
        <img className="page-rise" src="/hero/computer.png?v=4" alt="PrintHub print queue on the shop computer" />
      </header>

      <section className="section contact-layout">
        <form className="card form contact-form" onSubmit={submit} noValidate>
          <h2>Contact form</h2>
          <label htmlFor="contact-name">
            Your name
            <input id="contact-name" name="name" autoComplete="name" maxLength={80} value={draft.name} onChange={(e) => set("name", e.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "contact-name-error" : undefined} />
            {errors.name && <span className="field-error" id="contact-name-error">{errors.name}</span>}
          </label>
          <label htmlFor="contact-shop">
            Shop name
            <input id="contact-shop" name="shop" autoComplete="organization" maxLength={80} value={draft.shop} onChange={(e) => set("shop", e.target.value)} aria-invalid={Boolean(errors.shop)} aria-describedby={errors.shop ? "contact-shop-error" : undefined} />
            {errors.shop && <span className="field-error" id="contact-shop-error">{errors.shop}</span>}
          </label>
          <label htmlFor="contact-email">
            Email
            <input id="contact-email" name="email" type="email" autoComplete="email" maxLength={120} value={draft.email} onChange={(e) => set("email", e.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "contact-email-error" : undefined} />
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
            <textarea id="contact-message" name="message" rows={6} maxLength={1200} value={draft.message} onChange={(e) => set("message", e.target.value)} aria-invalid={Boolean(errors.message)} aria-describedby={errors.message ? "contact-message-error" : undefined} />
            {errors.message && <span className="field-error" id="contact-message-error">{errors.message}</span>}
          </label>
          <button type="submit" className="btn">Open a GitHub issue</button>
          {status && <p className="contact-status" role="status">{status}</p>}
          {issueUrl && <p><a className="text-link" href={issueUrl} target="_blank" rel="noreferrer">Open the prepared GitHub issue</a></p>}
        </form>

        <aside className="contact-side">
          <article>
            <h2>Before you install</h2>
            <p>Windows 10 or 11, or macOS on Apple Silicon or Intel. The printer must already be installed on that computer.</p>
            <p>Customer upload uses the shop Wi-Fi. The phone and the shop computer need to be on that same network.</p>
          </article>
          <article>
            <h2>Other ways in</h2>
            <p><Link to="/download" className="text-link">Open downloads</Link></p>
            <p><Link to="/register" className="text-link">Create free account</Link></p>
            <p><a className="text-link" href="https://github.com/mani1028/printhub" target="_blank" rel="noreferrer">Open the PrintHub repository</a></p>
          </article>
        </aside>
      </section>
    </main>
  );
}
