import { useEffect, useState } from "react";
import { Check, MessageCircle, Phone } from "lucide-react";
import { Modal } from "./Modal";
import { useI18n } from "../i18n";
import {
	formatIndianMobile,
	formatKhataReminderMessage,
	normalizeIndianMobile,
	openWhatsApp,
} from "../lib/whatsapp";
import { fmtRupee } from "../lib/khata";
import type { KhataAccount, Settings } from "../lib/types";

export interface WhatsAppPromptModalProps {
	open: boolean;
	title: string;
	recipientName?: string;
	initialPhone?: string;
	message: string;
	onSavePhone?: (phone: string) => void;
	onSent?: (phone: string) => void;
	onClose: () => void;
}

export function WhatsAppPromptModal({
	open,
	title,
	recipientName,
	initialPhone,
	message,
	onSavePhone,
	onSent,
	onClose,
}: WhatsAppPromptModalProps) {
	const { t } = useI18n();
	const [phone, setPhone] = useState(initialPhone ?? "");
	const [text, setText] = useState(message);
	const [err, setErr] = useState("");
	const [sending, setSending] = useState(false);

	useEffect(() => {
		if (!open) return;
		setPhone(initialPhone ?? "");
		setText(message);
		setErr("");
		setSending(false);
	}, [open, initialPhone, message]);

	const handleSend = async () => {
		const norm = normalizeIndianMobile(phone);
		if (!norm) {
			setErr("Enter a valid 10-digit Indian mobile number (starts with 6–9).");
			return;
		}
		setErr("");
		setSending(true);
		const formatted = norm.slice(2);
		onSavePhone?.(formatted);
		const res = await openWhatsApp(norm, text);
		setSending(false);
		if (!res.ok) {
			setErr(res.error);
			return;
		}
		onSent?.(formatted);
		onClose();
	};

	return (
		<Modal open={open} title={title} onClose={onClose}>
			<div className="wa-prompt">
				<p className="small muted" style={{ margin: 0 }}>
					Opens WhatsApp with the message filled in. You press Send yourself — no paid API needed.
				</p>
				<div className="st-field">
					<label htmlFor="wa-phone-input">
						{recipientName ? `${recipientName}'s mobile number` : "Customer mobile number"} (10 digits)
					</label>
					<div className="wa-phone-wrap">
						<span className="wa-cc">+91</span>
						<input
							id="wa-phone-input"
							className="ui-input"
							inputMode="tel"
							placeholder="98765 43210"
							value={phone}
							onChange={(e) => {
								setPhone(e.target.value);
								setErr("");
							}}
							onKeyDown={(e) => {
								if (e.key === "Enter") {
									e.preventDefault();
									void handleSend();
								}
							}}
						/>
					</div>
				</div>
				<div className="st-field">
					<label htmlFor="wa-msg-preview">Message preview</label>
					<textarea
						id="wa-msg-preview"
						className="ui-input wa-textarea"
						rows={6}
						value={text}
						onChange={(e) => setText(e.target.value)}
					/>
				</div>
				{err && <p className="walkin-err" role="alert">{err}</p>}
				<div className="row">
					<button
						type="button"
						className="btn wa-btn"
						disabled={sending}
						onClick={() => void handleSend()}
					>
						<MessageCircle size={15} aria-hidden="true" />
						<span>{t("whatsapp.openWhatsApp")}</span>
					</button>
					<button type="button" className="btn secondary" onClick={onClose}>
						{t("common.cancel")}
					</button>
				</div>
			</div>
		</Modal>
	);
}

export interface BulkKhataReminderModalProps {
	open: boolean;
	settings: Settings;
	dueRows: { acc: KhataAccount; balance: number }[];
	onSavePhone: (accountId: string, phone: string) => void;
	onFlash: (msg: string) => void;
	onClose: () => void;
}

export function BulkKhataReminderModal({
	open,
	settings,
	dueRows,
	onSavePhone,
	onFlash,
	onClose,
}: BulkKhataReminderModalProps) {
	const { t } = useI18n();
	const [sentIds, setSentIds] = useState<Set<string>>(() => new Set());
	const [draftPhones, setDraftPhones] = useState<Record<string, string>>({});
	const [rowErr, setRowErr] = useState<Record<string, string>>({});

	useEffect(() => {
		if (!open) return;
		setSentIds(new Set());
		setDraftPhones({});
		setRowErr({});
	}, [open]);

	const sendRow = async (acc: KhataAccount, balance: number) => {
		const raw = (draftPhones[acc.id] ?? acc.phone ?? "").trim();
		const norm = normalizeIndianMobile(raw);
		if (!norm) {
			setRowErr((prev) => ({
				...prev,
				[acc.id]: "Enter a 10-digit mobile number",
			}));
			return;
		}
		setRowErr((prev) => {
			const next = { ...prev };
			delete next[acc.id];
			return next;
		});
		if (!acc.phone || normalizeIndianMobile(acc.phone) !== norm) {
			onSavePhone(acc.id, norm.slice(2));
		}
		const msg = formatKhataReminderMessage(settings, acc, balance);
		const res = await openWhatsApp(norm, msg);
		if (!res.ok) {
			onFlash(res.error);
			return;
		}
		setSentIds((prev) => new Set(prev).add(acc.id));
	};

	return (
		<Modal
			open={open}
			title={`Remind regulars with dues (${dueRows.length})`}
			onClose={onClose}
			wide
		>
			<div className="wa-bulk">
				<p className="small muted" style={{ margin: "0 0 12px" }}>
					Click one button at a time to open WhatsApp for each regular and press Send.
				</p>
				<div className="wa-bulk-list">
					{dueRows.map(({ acc, balance }) => {
						const hasValid = Boolean(normalizeIndianMobile(acc.phone));
						const done = sentIds.has(acc.id);
						return (
							<div key={acc.id} className="wa-bulk-row">
								<div className="wa-bulk-info">
									<strong>{acc.name}</strong>
									<span className="pill amber">{fmtRupee(balance)} due</span>
									{hasValid ? (
										<span className="small muted wa-bulk-phone">
											<Phone size={12} aria-hidden="true" /> {formatIndianMobile(acc.phone)}
										</span>
									) : (
										<div className="wa-bulk-addphone">
											<input
												aria-label={`Mobile number for ${acc.name}`}
												placeholder="10-digit mobile"
												value={draftPhones[acc.id] ?? ""}
												onChange={(e) =>
													setDraftPhones((p) => ({ ...p, [acc.id]: e.target.value }))
												}
											/>
											{rowErr[acc.id] && (
												<span className="wa-bulk-err">{rowErr[acc.id]}</span>
											)}
										</div>
									)}
								</div>
								<button
									type="button"
									className={"btn small " + (done ? "secondary" : "wa-btn")}
									onClick={() => void sendRow(acc, balance)}
								>
									{done ? (
										<>
											<Check size={13} aria-hidden="true" />
											<span>Opened</span>
										</>
									) : (
										<>
											<MessageCircle size={13} aria-hidden="true" />
											<span>{t("whatsapp.openWhatsApp")}</span>
										</>
									)}
								</button>
							</div>
						);
					})}
				</div>
				<div className="row" style={{ marginTop: 14 }}>
					<button type="button" className="btn secondary" onClick={onClose}>
						{t("common.done")}
					</button>
				</div>
			</div>
		</Modal>
	);
}

export default WhatsAppPromptModal;
