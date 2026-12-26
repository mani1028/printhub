import { useState, type FormEvent } from "react";
import { Lightbulb, Lock, Printer, Wrench, CheckCircle2 } from "lucide-react";
import { Modal } from "../components/Modal";
import { PageWrap } from "../components/PageWrap";
import { apiConfigured, submitAdminSuggestion, submitFeedback } from "../lib/api";
import {
	SUGGESTION_KINDS,
	validateSuggestion,
	type SuggestionDraft,
	type SuggestionErrors,
} from "../lib/suggestionForm";

const KIND_OPTIONS: { value: string; label: string }[] = [
	{ value: "Suggestion", label: "Suggestion" },
	{ value: "Problem", label: "Bug report" },
	{ value: "Feature request", label: "Feature request" },
];

export function Suggestions({
	shopName,
	ownerName,
	email,
}: {
	shopName: string;
	ownerName: string;
	email: string;
}) {
	const initial: SuggestionDraft = {
		kind: "Suggestion",
		title: "",
		message: "",
		name: ownerName,
		email,
	};
	const [draft, setDraft] = useState<SuggestionDraft>(initial);
	const [errors, setErrors] = useState<SuggestionErrors>({});
	const [status, setStatus] = useState("");
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [sent, setSent] = useState(false);

	const set = (key: keyof SuggestionDraft, value: string) => {
		setDraft((current) => ({ ...current, [key]: value }));
		setErrors((current) => ({ ...current, [key]: undefined }));
		setError("");
	};

	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const next = validateSuggestion(draft);
		setErrors(next);
		const first = (Object.keys(next) as (keyof SuggestionDraft)[]).find(
			(key) => next[key],
		);
		if (first) {
			setStatus("");
			document.getElementById(first === "kind" ? "suggest-kind-0" : "suggest-" + first)?.focus();
			return;
		}
		if (!apiConfigured) {
			setError("Feedback service is not configured on this build.");
			return;
		}
		setBusy(true);
		setError("");
		setStatus("");
		try {
			const res = await submitFeedback({
				kind: "suggestion",
				topic: (draft.kind + ": " + draft.title.trim()).slice(0, 120),
				message: draft.message.trim(),
				name: draft.name.trim(),
				email: draft.email.trim(),
				shop_name: shopName,
			});
			// Also show it live in the PrintHub Admin panel; failures are ignored on purpose.
			void submitAdminSuggestion({
				type:
					draft.kind === "Problem"
						? "bug"
						: draft.kind === "Feature request"
							? "feature"
							: "suggestion",
				title: draft.title.trim(),
				details: draft.message.trim(),
				shop_name: shopName,
				sender_name: draft.name.trim(),
				sender_email: draft.email.trim(),
			});
			setStatus(res.message || "Thank you — your suggestion was sent privately.");
			setSent(true);
			setDraft({ ...initial, title: "", message: "" });
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not send your suggestion. Please try again.");
		} finally {
			setBusy(false);
		}
	};

	const kindOptions = KIND_OPTIONS.some((o) => o.value === draft.kind)
		? KIND_OPTIONS
		: [...KIND_OPTIONS, { value: draft.kind, label: draft.kind }];
	return (
		<PageWrap
			title="Suggestions"
			sub="Share an idea, report a printer bug, or ask for a counter tool. Notes are sent privately to the PrintHub team — never posted publicly."
		>
			<div className="suggest-layout">
				<form
					className="card section-card suggest-form"
					onSubmit={(e) => { void submit(e); }}
					noValidate
				>
					<div className="field">
						<span className="suggest-label" id="suggest-kind-label">Type</span>
						<div
							className="suggest-seg"
							role="radiogroup"
							aria-labelledby="suggest-kind-label"
						>
							{kindOptions.map((o, i) => (
								<label
									key={o.value}
									className={"suggest-radio" + (draft.kind === o.value ? " on" : "")}
								>
									<input
										id={"suggest-kind-" + i}
										type="radio"
										name="suggest-kind"
										value={o.value}
										checked={draft.kind === o.value}
										onChange={() => set("kind", o.value)}
									/>
									<span className="suggest-radio-text">{o.label}</span>
								</label>
							))}
						</div>
						{errors.kind && (
							<span className="field-error" id="suggest-kind-error">
								{errors.kind}
							</span>
						)}
					</div>
					<div className="field">
						<label htmlFor="suggest-title">Short title</label>
						<input
							id="suggest-title"
							maxLength={80}
							value={draft.title}
							onChange={(e) => set("title", e.target.value)}
							placeholder="e.g. Quick reprint button on counter queue"
							aria-invalid={Boolean(errors.title)}
							aria-describedby={errors.title ? "suggest-title-error" : undefined}
						/>
						{errors.title && (
							<span className="field-error" id="suggest-title-error">
								{errors.title}
							</span>
						)}
					</div>
					<div className="field">
						<div className="suggest-label-row">
							<label htmlFor="suggest-message">Details</label>
							<span
								className={"small suggest-count" + (draft.message.length > 1100 ? " warn" : "")}
								aria-live="off"
							>
								{draft.message.length} / 1200
							</span>
						</div>
						<textarea
							id="suggest-message"
							rows={6}
							maxLength={1200}
							value={draft.message}
							onChange={(e) => set("message", e.target.value)}
							placeholder="What happened, or what would make your counter faster?"
							aria-invalid={Boolean(errors.message)}
							aria-describedby={
								errors.message
									? "suggest-message-hint suggest-message-error"
									: "suggest-message-hint"
							}
						/>
						<span className="small muted" id="suggest-message-hint">
							12 to 1200 characters.
						</span>
						{errors.message && (
							<span className="field-error" id="suggest-message-error">
								{errors.message}
							</span>
						)}
					</div>
					<div className="suggest-pair">
						<div className="field">
							<label htmlFor="suggest-name">
								Your name <span className="muted">(optional)</span>
							</label>
							<input
								id="suggest-name"
								autoComplete="name"
								maxLength={80}
								value={draft.name}
								onChange={(e) => set("name", e.target.value)}
								aria-invalid={Boolean(errors.name)}
								aria-describedby={errors.name ? "suggest-name-error" : undefined}
							/>
							{errors.name && (
								<span className="field-error" id="suggest-name-error">
									{errors.name}
								</span>
							)}
						</div>
						<div className="field">
							<label htmlFor="suggest-email">
								Email <span className="muted">(optional)</span>
							</label>
							<input
								id="suggest-email"
								type="email"
								autoComplete="email"
								maxLength={120}
								value={draft.email}
								onChange={(e) => set("email", e.target.value)}
								aria-invalid={Boolean(errors.email)}
								aria-describedby={errors.email ? "suggest-email-error" : undefined}
							/>
							{errors.email && (
								<span className="field-error" id="suggest-email-error">
									{errors.email}
								</span>
							)}
						</div>
					</div>
					{error && (
						<p className="error suggest-error" role="alert">
							{error}
						</p>
					)}
					<div className="suggest-actions">
						<p className="small muted suggest-shop">
							Shop on this note: <strong>{shopName || "—"}</strong>
						</p>
						<button type="submit" className="btn" disabled={busy}>
							{busy ? "Sending…" : "Send suggestion"}
						</button>
					</div>
					{status && !sent && (
						<p className="suggest-status" role="status">
							{status}
						</p>
					)}
				</form>
				<aside className="card section-card suggest-info" aria-label="Private feedback">
					<div className="suggest-info-badge" aria-hidden="true">
						<Lock size={20} />
					</div>
					<h2 className="card-title">Private feedback</h2>
					<p className="small muted suggest-info-lead">
						Only the PrintHub team reads your note. Nothing is posted publicly.
					</p>
					<ul className="suggest-tips">
						<li>
							<Printer size={18} aria-hidden="true" />
							<span>
								<strong>Print bug?</strong> Include the printer model and what you
								expected to print.
							</span>
						</li>
						<li>
							<Wrench size={18} aria-hidden="true" />
							<span>
								<strong>New counter tool?</strong> Describe your shop workflow, step by step.
							</span>
						</li>
						<li>
							<Lightbulb size={18} aria-hidden="true" />
							<span>
								<strong>Want a reply?</strong> Add your email — it is optional and never shared.
							</span>
						</li>
					</ul>
				</aside>
			</div>
			<Modal
				open={sent}
				title="Suggestion sent"
				onClose={() => { setSent(false); setStatus(""); }}
				footer={
					<button type="button" className="btn" onClick={() => { setSent(false); setStatus(""); }}>
						Done
					</button>
				}
			>
				<div className="suggest-success">
					<div className="suggest-success-badge" aria-hidden="true">
						<CheckCircle2 size={32} />
					</div>
					<h3>Thank you!</h3>
					<p className="muted">
						{status || "Your note was sent privately to the PrintHub team."} We read every
						note — we only reach out if you left an email.
					</p>
				</div>
			</Modal>
		</PageWrap>
	);
}
