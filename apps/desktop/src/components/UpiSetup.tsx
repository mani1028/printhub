import { CheckCircle2, FlaskConical, ImagePlus, Info, QrCode, Trash2 } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { upiPayUri, validUpiId } from "../lib/upi";
import { decodeUpiQrFile, validateUpiId } from "../lib/upiQr";
import type { Settings } from "../lib/types";
import { Modal } from "./Modal";

type Note = { kind: "ok" | "warn" | "err"; text: string; detail?: string };

/** Shop UPI ID + Test ₹1 QR + Merchant QR upload (Settings → Billing & Payments). */
export function UpiSetup({
	settings,
	patch,
	flash,
}: {
	settings: Settings;
	patch: (p: Partial<Settings>) => void;
	flash: (m: string) => void;
}) {
	const fileRef = useRef<HTMLInputElement>(null);
	const [busy, setBusy] = useState(false);
	const [note, setNote] = useState<Note | null>(null);
	const [testOpen, setTestOpen] = useState(false);
	const [testQr, setTestQr] = useState("");
	/** UPI ID read from the uploaded Merchant QR in this session (trusted → green status). */
	const [qrUpiId, setQrUpiId] = useState<string | null>(null);
	const upiId = settings.upiId ?? "";
	const check = validateUpiId(upiId);
	const idOk = validUpiId(upiId);
	const hasQr = Boolean(settings.upiQrImage);
	const mode = settings.upiMode === "merchant_qr" ? "merchant_qr" : "upi_id";
	const fromQr = Boolean(hasQr && qrUpiId && qrUpiId.toLowerCase() === upiId.trim().toLowerCase());
	const trusted = check.valid && (check.known || fromQr);
	const statusText = check.valid
		? check.known
			? check.message
			: fromQr
				? "Looks good — read from your uploaded Merchant QR."
				: check.message
		: check.message;
	const testUri = idOk
		? upiPayUri({ pa: upiId, pn: settings.shopName, am: 1, tn: "PrintHub test", tr: "PHTEST" })
		: null;

	useEffect(() => {
		if (!testOpen || !testUri) {
			setTestQr("");
			return;
		}
		let live = true;
		QRCode.toDataURL(testUri, { width: 260, margin: 1 })
			.then((u) => live && setTestQr(u))
			.catch(() => live && setTestQr(""));
		return () => {
			live = false;
		};
	}, [testOpen, testUri]);

	async function onFile(file: File | undefined) {
		if (!file) return;
		setBusy(true);
		setNote(null);
		try {
			const res = await decodeUpiQrFile(file);
			if (res.extractedUpiId) {
				setQrUpiId(res.extractedUpiId);
				patch({ upiId: res.extractedUpiId, upiQrImage: res.qrImageDataUrl, upiMode: "upi_id" });
				setNote({
					kind: "ok",
					text: "✓ Extracted " + res.extractedUpiId + " from QR",
					detail: res.merchantName ? "Merchant name on QR: " + res.merchantName : undefined,
				});
			} else {
				patch({
					upiQrImage: res.qrImageDataUrl,
					upiMode: idOk ? mode : "merchant_qr",
				});
				setNote({
					kind: "warn",
					text: "Couldn’t read a UPI ID automatically from this photo — we saved your QR image so customers can still scan it at Billing → Collect.",
					detail: idOk ? "Your typed UPI ID is kept. Pick which QR to show below." : undefined,
				});
			}
		} catch (e) {
			setNote({ kind: "err", text: e instanceof Error ? e.message : "Couldn’t read that image." });
		} finally {
			setBusy(false);
			if (fileRef.current) fileRef.current.value = "";
		}
	}

	return (
		<div className="upi-setup">
			<div className="st-field">
				<label htmlFor="upi-id">Shop UPI ID</label>
				<div className="upi-id-row">
					<input
						id="upi-id"
						className="ui-input"
						value={upiId}
						placeholder="yourshop@upi or paytmqr...@paytm"
						autoCapitalize="off"
						autoCorrect="off"
						spellCheck={false}
						onChange={(e) => patch({ upiId: e.target.value })}
					/>
					<button
						type="button"
						className="btn secondary upi-test-btn"
						disabled={!idOk}
						onClick={() => setTestOpen(true)}
						title={idOk ? "Show a ₹1 test QR" : "Enter a valid UPI ID first"}
					>
						<FlaskConical size={16} aria-hidden /> Test ₹1 QR
					</button>
				</div>
				{upiId.trim() ? (
					<p className={"upi-hint " + (check.valid ? (trusted ? "is-ok" : "is-warn") : "is-err")} role="status">
						{(trusted ? "✓ " : "") + statusText}
					</p>
				) : (
					<p className="upi-hint">Used for receipts and customer UPI payments. Long merchant IDs? Upload your QR below instead of typing.</p>
				)}
			</div>

			<div className="upi-qr-card">
				<div className="upi-qr-head">
					<QrCode size={18} aria-hidden />
					<div>
						<strong>Merchant QR</strong>
						<p>
							Have a PhonePe, Paytm, GPay, or BharatPe standee QR? Upload a photo — Print Hub reads your
							long merchant UPI ID automatically, or shows your QR directly.
						</p>
					</div>
				</div>

				<input
					ref={fileRef}
					id="merchant-qr-file"
					type="file"
					accept="image/png,image/jpeg,image/webp"
					className="upi-file"
					aria-label="Upload Merchant QR file"
					onChange={(e) => void onFile(e.target.files?.[0])}
				/>

				{hasQr ? (
					<div className="upi-qr-saved">
						<img src={settings.upiQrImage} alt="Saved Merchant QR" width={96} height={96} />
						<div className="upi-qr-actions">
							<span className="upi-saved-label">Merchant QR saved</span>
							<div className="row">
								<button type="button" className="btn small secondary" disabled={busy} onClick={() => fileRef.current?.click()}>
									<ImagePlus size={14} aria-hidden /> {busy ? "Reading…" : "Replace QR"}
								</button>
								<button
									type="button"
									className="btn small secondary danger"
									onClick={() => {
										setQrUpiId(null);
										patch({ upiQrImage: undefined, upiMode: "upi_id" });
										setNote(null);
										flash("Merchant QR removed.");
									}}
								>
									<Trash2 size={14} aria-hidden /> Remove
								</button>
							</div>
						</div>
					</div>
				) : (
					<button type="button" className="btn upi-upload-btn" disabled={busy} onClick={() => fileRef.current?.click()}>
						<ImagePlus size={16} aria-hidden /> {busy ? "Reading QR…" : "Upload Merchant QR"}
					</button>
				)}

				{note && (
					<div className={"upi-note is-" + note.kind} role="status">
						{note.kind === "ok" ? <CheckCircle2 size={16} aria-hidden /> : <Info size={16} aria-hidden />}
						<div>
							<span className="upi-note-text">{note.text}</span>
							{note.detail && <span className="upi-note-detail">{note.detail}</span>}
						</div>
					</div>
				)}

				{hasQr && idOk && (
					<div className="upi-mode" role="radiogroup" aria-label="Show on Collect screen">
						<span className="upi-mode-label">Show on Collect screen</span>
						<div className="upi-choice-grid">
							<label className={"upi-choice" + (mode === "upi_id" ? " on" : "")}>
								<input
									type="radio"
									name="upi-collect-display"
									checked={mode === "upi_id"}
									onChange={() => patch({ upiMode: "upi_id" })}
								/>
								<span className="upi-choice-text">
									<span className="upi-choice-title">
										Dynamic amount QR <span className="upi-choice-badge">Recommended</span>
									</span>
									<span className="upi-choice-sub">Pre-fills the exact bill total</span>
								</span>
							</label>
							<label className={"upi-choice" + (mode === "merchant_qr" ? " on" : "")}>
								<input
									type="radio"
									name="upi-collect-display"
									checked={mode === "merchant_qr"}
									onChange={() => patch({ upiMode: "merchant_qr" })}
								/>
								<span className="upi-choice-text">
									<span className="upi-choice-title">Uploaded merchant QR</span>
									<span className="upi-choice-sub">Shows your saved standee photo</span>
								</span>
							</label>
						</div>
					</div>
				)}
				{hasQr && !idOk && (
					<p className="upi-hint">
						Billing → Collect will show this QR. Phone pay on the customer’s phone needs a UPI ID.
					</p>
				)}
			</div>

			<Modal
				open={testOpen}
				title="Test ₹1 UPI QR"
				onClose={() => setTestOpen(false)}
				footer={
					<button type="button" className="btn" onClick={() => setTestOpen(false)}>
						Done
					</button>
				}
			>
				<div className="upi-test">
					{testQr ? <img src={testQr} width={240} height={240} alt="Test ₹1 UPI QR code" /> : <p className="small muted">Preparing QR…</p>}
					<p className="upi-test-id">{upiId.trim()}</p>
					<p className="small muted">
						Scan with GPay, PhonePe, or Paytm to confirm your registered shop/bank name appears — you don’t
						need to complete the ₹1 payment.
					</p>
				</div>
			</Modal>
		</div>
	);
}
