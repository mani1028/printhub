import { invoke } from "@tauri-apps/api/core";
import { useState, type FormEvent } from "react";
import { inTauri } from "../lib/tauri";
import {
  SUGGESTION_KINDS,
  isSuggestionIssueUrl,
  suggestionIssueUrl,
  validateSuggestion,
  type SuggestionDraft,
  type SuggestionErrors,
} from "../lib/suggestionForm";

type Props = {
  shopName: string;
  ownerName: string;
  email: string;
};

const usableEmail = (value: string) => (value.includes("@") && !value.endsWith("@local") ? value : "");

export function Suggestions({ shopName, ownerName, email }: Props) {
  const [draft, setDraft] = useState<SuggestionDraft>({
    kind: "Suggestion",
    title: "",
    message: "",
    name: ownerName,
    email: usableEmail(email),
  });
  const [errors, setErrors] = useState<SuggestionErrors>({});
  const [issueUrl, setIssueUrl] = useState("");
  const [status, setStatus] = useState("");

  const set = (key: keyof SuggestionDraft, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = validateSuggestion(draft);
    setErrors(next);
    const first = (Object.keys(next) as (keyof SuggestionDraft)[]).find((key) => next[key]);
    if (first) {
      setStatus("");
      setIssueUrl("");
      document.getElementById(`suggest-${first}`)?.focus();
      return;
    }
    // ASVS V1.2 / V2.2: trim and check fields, then open only the PrintHub GitHub issue URL.
    const url = suggestionIssueUrl(draft, shopName);
    if (!isSuggestionIssueUrl(url)) {
      setStatus("The note is too long to open on GitHub. Shorten the message and send again.");
      setIssueUrl("");
      return;
    }
    setIssueUrl(url);
    try {
      if (inTauri) await invoke("open_github_issue", { url });
      else {
        const opened = window.open(url, "_blank");
        if (!opened) {
          setStatus("The browser blocked the new tab. Use the prepared issue link below.");
          return;
        }
        opened.opener = null;
      }
      setStatus("Finish sending on GitHub. PrintHub has no mail inbox, so this opens a new issue with your note.");
    } catch {
      setStatus("GitHub did not open. Use the prepared issue link below.");
    }
  };

  return (
    <>
      <div className="pagehead">
        <h1>Suggestions</h1>
        <div className="muted">Send a feature request, a suggestion, or a problem with the shop app.</div>
      </div>
      <form className="card suggest-form" onSubmit={submit} noValidate>
        <p className="suggest-lead">PrintHub has no mail inbox. Opening a GitHub issue sends this note. Documents on this computer are not attached.</p>
        <div className="field">
          <label htmlFor="suggest-kind">Kind</label>
          <select id="suggest-kind" value={draft.kind} onChange={(e) => set("kind", e.target.value)} aria-invalid={Boolean(errors.kind)} aria-describedby={errors.kind ? "suggest-kind-error" : undefined}>
            {SUGGESTION_KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
          </select>
          {errors.kind && <span className="field-error" id="suggest-kind-error">{errors.kind}</span>}
        </div>
        <div className="field">
          <label htmlFor="suggest-title">Title</label>
          <input id="suggest-title" maxLength={80} value={draft.title} onChange={(e) => set("title", e.target.value)} aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? "suggest-title-error" : undefined} />
          {errors.title && <span className="field-error" id="suggest-title-error">{errors.title}</span>}
        </div>
        <div className="field">
          <label htmlFor="suggest-message">Message</label>
          <textarea id="suggest-message" rows={7} maxLength={1200} value={draft.message} onChange={(e) => set("message", e.target.value)} aria-invalid={Boolean(errors.message)} aria-describedby={errors.message ? "suggest-message-hint suggest-message-error" : "suggest-message-hint"} />
          <span className="small muted" id="suggest-message-hint">12 to 1200 characters.</span>
          {errors.message && <span className="field-error" id="suggest-message-error">{errors.message}</span>}
        </div>
        <div className="suggest-pair">
          <div className="field">
            <label htmlFor="suggest-name">Your name <span className="muted">optional</span></label>
            <input id="suggest-name" autoComplete="name" maxLength={80} value={draft.name} onChange={(e) => set("name", e.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "suggest-name-error" : undefined} />
            {errors.name && <span className="field-error" id="suggest-name-error">{errors.name}</span>}
          </div>
          <div className="field">
            <label htmlFor="suggest-email">Email <span className="muted">optional</span></label>
            <input id="suggest-email" type="email" autoComplete="email" maxLength={120} value={draft.email} onChange={(e) => set("email", e.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "suggest-email-error" : undefined} />
            {errors.email && <span className="field-error" id="suggest-email-error">{errors.email}</span>}
          </div>
        </div>
        <p className="small muted">Shop on this note: {shopName}</p>
        <button type="submit" className="btn">Open a GitHub issue</button>
        {status && <p className="suggest-status" role="status">{status}</p>}
        {issueUrl && <p><a href={issueUrl} target="_blank" rel="noreferrer">Open the prepared GitHub issue</a></p>}
      </form>
    </>
  );
}
