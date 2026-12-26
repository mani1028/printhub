import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
	Copy,
	Pencil,
	Plus,
	QrCode,
	RotateCcw,
	Trash2,
	UserCheck,
	UserX,
	Users,
} from "lucide-react";
import { Modal } from "./Modal";
import {
	newPhoneToken,
	uid,
	type Settings,
	type StaffMember,
	type StaffRole,
} from "../lib/types";

const ROLE_LABELS: Record<StaffRole, string> = {
	owner: "Owner",
	cashier: "Cashier",
	operator: "Operator",
};

const ROLE_HINTS: Record<StaffRole, string> = {
	owner: "Full shop access, pricing, settings & staff management.",
	cashier: "Billing, cash/UPI collection, receipts & print queue.",
	operator: "Print requests, PDF tools & marking jobs ready/done.",
};

export function StaffSettingsCard({
	settings,
	patch,
	flash,
	fail,
	staffBaseUrl,
	offlineDemo,
	onDemoSignIn,
}: {
	/** Offline demo: hide personal /staff phone links and their QR codes. */
	offlineDemo?: boolean;
	onDemoSignIn?: () => void;
	settings: Settings;
	patch: (p: Partial<Settings>) => void;
	flash: (m: string) => void;
	fail: (e: unknown) => void;
	staffBaseUrl: string;
}) {
	const staff = settings.staff ?? [];
	const [editing, setEditing] = useState<StaffMember | null>(null);
	const [adding, setAdding] = useState(false);
	const [name, setName] = useState("");
	const [role, setRole] = useState<StaffRole>("operator");
	const [pin, setPin] = useState("");
	const [qrWorker, setQrWorker] = useState<StaffMember | null>(null);
	const [qrDataUrl, setQrDataUrl] = useState("");

	const workerPhoneUrl = (w: StaffMember) => {
		const base = (staffBaseUrl || `http://192.168.1.10:${settings.serverPort || 8791}`).replace(
			/\/+$/,
			"",
		);
		return `${base}/staff?key=${encodeURIComponent(w.phoneToken)}`;
	};

	useEffect(() => {
		if (!qrWorker || offlineDemo) {
			setQrDataUrl("");
			return;
		}
		let live = true;
		QRCode.toDataURL(workerPhoneUrl(qrWorker), { width: 220, margin: 1 })
			.then((url) => {
				if (live) setQrDataUrl(url);
			})
			.catch(() => {
				if (live) setQrDataUrl("");
			});
		return () => {
			live = false;
		};
	}, [qrWorker, staffBaseUrl, offlineDemo]);

	const openAdd = () => {
		setEditing(null);
		setName("");
		setRole("operator");
		setPin("");
		setAdding(true);
	};

	const openEdit = (w: StaffMember) => {
		setAdding(false);
		setEditing(w);
		setName(w.name);
		setRole(w.role);
		setPin(w.pin);
	};

	const closeForm = () => {
		setAdding(false);
		setEditing(null);
	};

	const saveWorker = () => {
		const cleanName = name.trim();
		const cleanPin = pin.replace(/\D/g, "").slice(0, 6);
		if (!cleanName) {
			fail(new Error("Enter the worker's name."));
			return;
		}
		if (cleanPin.length !== 4) {
			fail(new Error("Enter a 4-digit PIN (numbers only)."));
			return;
		}
		const duplicatePin = staff.some(
			(w) => w.pin === cleanPin && w.id !== editing?.id,
		);
		if (duplicatePin) {
			fail(new Error("Another worker already uses that 4-digit PIN. Pick a unique PIN."));
			return;
		}

		if (editing) {
			patch({
				staff: staff.map((w) =>
					w.id === editing.id
						? { ...w, name: cleanName, role, pin: cleanPin }
						: w,
				),
			});
			flash(`Updated ${cleanName}.`);
		} else {
			const next: StaffMember = {
				id: uid(),
				name: cleanName,
				role,
				pin: cleanPin,
				active: true,
				phoneToken: newPhoneToken(),
				createdAt: Date.now(),
			};
			patch({ staff: [...staff, next] });
			flash(`Added ${cleanName} (${ROLE_LABELS[role]}).`);
		}
		closeForm();
	};

	const toggleActive = (w: StaffMember) => {
		patch({
			staff: staff.map((x) =>
				x.id === w.id ? { ...x, active: !x.active } : x,
			),
		});
		flash(w.active ? `${w.name} disabled.` : `${w.name} re-enabled.`);
	};

	const revokePhone = (w: StaffMember) => {
		const rotated = newPhoneToken();
		patch({
			staff: staff.map((x) =>
				x.id === w.id ? { ...x, phoneToken: rotated } : x,
			),
		});
		if (qrWorker?.id === w.id) {
			setQrWorker({ ...w, phoneToken: rotated });
		}
		flash(`Revoked ${w.name}'s old phone link and generated a fresh one.`);
	};

	const removeWorker = (w: StaffMember) => {
		if (!confirm(`Remove ${w.name} from staff? Their past reports stay intact.`)) {
			return;
		}
		patch({ staff: staff.filter((x) => x.id !== w.id) });
		flash(`Removed ${w.name}.`);
	};

	const copyPhoneLink = async (w: StaffMember) => {
		try {
			await navigator.clipboard.writeText(workerPhoneUrl(w));
			flash(`Copied ${w.name}'s personal phone link.`);
		} catch (e) {
			fail(e);
		}
	};

	return (
		<section className="card section-card">
			<div className="spread" style={{ gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
				<div>
					<h2 className="card-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
						<Users size={18} aria-hidden="true" />
						Staff &amp; worker PINs
					</h2>
					<p className="muted small" style={{ marginTop: 4 }}>
						Give each worker a 4-digit PIN and personal phone link so every print and cash/UPI collection shows who handled it in Reports.
					</p>
				</div>
				<button type="button" className="btn primary" onClick={openAdd}>
					<Plus size={15} aria-hidden="true" />
					Add worker
				</button>
			</div>

			{offlineDemo && (
				<div className="demo-lock-notice" role="note" style={{ marginBottom: 14 }}>
					<span className="demo-lock-notice-icon" aria-hidden="true">
						<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
							<rect x="4" y="10.5" width="16" height="10" rx="2.5" />
							<path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
						</svg>
					</span>
					<p>Sign in free to link extra computers, set up your Mobile Counter (/staff), or activate your shop QR.</p>
					<button type="button" className="btn small secondary" onClick={onDemoSignIn}>
						Sign in
					</button>
				</div>
			)}

			{staff.length === 0 ? (
				<div className="staff-empty">
					<p style={{ margin: 0, fontWeight: 600 }}>Running solo? No workers needed.</p>
					<p className="muted small" style={{ margin: "6px 0 0" }}>
						When you hire counter staff, add them here to track cash &amp; UPI per worker and issue individual revocable phone links.
					</p>
				</div>
			) : (
				<div className="staff-list">
					{staff.map((w) => (
						<div className={"staff-row" + (w.active ? "" : " inactive")} key={w.id}>
							<div className="staff-row-main">
								<div className="staff-row-head">
									<strong>{w.name}</strong>
									<span className={"pill " + (w.role === "owner" ? "blue" : w.role === "cashier" ? "green" : "muted")}>
										{ROLE_LABELS[w.role]}
									</span>
									{!w.active && <span className="pill amber">Disabled</span>}
								</div>
								<div className="small muted">
									PIN: <span className="pin-dots" aria-label="4-digit PIN set">••••</span> · {offlineDemo ? "Phone link needs sign-in" : "Personal phone link active"}
								</div>
							</div>
							<div className="staff-row-actions">
								{!offlineDemo && (
								<button
									type="button"
									className="btn small secondary"
									disabled={!w.active}
									title="Show QR or copy personal mobile counter link"
									onClick={() => setQrWorker(w)}
								>
									<QrCode size={14} aria-hidden="true" />
									Phone link
								</button>
								)}
								{!offlineDemo && (
								<button
									type="button"
									className="btn small secondary"
									title="Revoke old phone link and generate a new token"
									onClick={() => revokePhone(w)}
								>
									<RotateCcw size={14} aria-hidden="true" />
									Revoke phone
								</button>
								)}
								<button
									type="button"
									className="btn small secondary"
									aria-label={`Edit ${w.name}`}
									onClick={() => openEdit(w)}
								>
									<Pencil size={14} aria-hidden="true" />
								</button>
								<button
									type="button"
									className="btn small secondary"
									aria-label={w.active ? `Disable ${w.name}` : `Enable ${w.name}`}
									title={w.active ? "Disable worker" : "Enable worker"}
									onClick={() => toggleActive(w)}
								>
									{w.active ? <UserX size={14} aria-hidden="true" /> : <UserCheck size={14} aria-hidden="true" />}
								</button>
								<button
									type="button"
									className="btn small danger"
									aria-label={`Delete ${w.name}`}
									onClick={() => removeWorker(w)}
								>
									<Trash2 size={14} aria-hidden="true" />
								</button>
							</div>
						</div>
					))}
				</div>
			)}

			{(adding || editing) && (
				<Modal
					open
					title={editing ? `Edit ${editing.name}` : "Add worker"}
					onClose={closeForm}
					wide={false}
				>
					<div className="stack" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
						<label className="field">
							<span className="field-name">Worker name</span>
							<input
								type="text"
								value={name}
								onChange={(e) => setName(e.target.value)}
								placeholder="e.g. Ravi"
								autoFocus
							/>
						</label>
						<label className="field">
							<span className="field-name">Role</span>
							<select
								value={role}
								onChange={(e) => setRole(e.target.value as StaffRole)}
							>
								<option value="owner">Owner</option>
								<option value="cashier">Cashier</option>
								<option value="operator">Operator</option>
							</select>
							<span className="small muted" style={{ marginTop: 4 }}>
								{ROLE_HINTS[role]}
							</span>
						</label>
						<label className="field">
							<span className="field-name">4-digit PIN</span>
							<input
								type="password"
								inputMode="numeric"
								maxLength={4}
								value={pin}
								onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
								placeholder="1234"
							/>
						</label>
						<div className="row" style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
							<button type="button" className="btn secondary" onClick={closeForm}>
								Cancel
							</button>
							<button type="button" className="btn primary" onClick={saveWorker}>
								{editing ? "Save changes" : "Add worker"}
							</button>
						</div>
					</div>
				</Modal>
			)}

			{qrWorker && !offlineDemo && (
				<Modal
					open
					title={`${qrWorker.name}'s phone link`}
					onClose={() => setQrWorker(null)}
					wide={false}
				>
					<div
						className="stack"
						style={{
							display: "flex",
							flexDirection: "column",
							alignItems: "center",
							gap: 16,
							textAlign: "center",
							paddingTop: 4,
						}}
					>
						<p className="muted small" style={{ margin: 0, lineHeight: 1.5, maxWidth: 360 }}>
							Scan on <strong>{qrWorker.name}</strong>'s phone on the same shop Wi-Fi. Every print and cash/UPI tap is tagged under {qrWorker.name}.
						</p>
						{qrDataUrl && (
							<div
								style={{
									padding: 12,
									background: "#ffffff",
									borderRadius: 16,
									border: "1px solid var(--line)",
									boxShadow: "0 2px 10px rgba(15, 23, 42, 0.05)",
								}}
							>
								<img
									src={qrDataUrl}
									alt={`QR code for ${qrWorker.name}'s mobile counter`}
									style={{ display: "block", width: 196, height: 196, borderRadius: 8 }}
								/>
							</div>
						)}
						<code
							className="hub-code"
							style={{
								display: "block",
								width: "100%",
								boxSizing: "border-box",
								padding: "10px 12px",
								borderRadius: 10,
								background: "#f8fafc",
								border: "1px solid var(--line)",
								fontSize: 12.5,
								lineHeight: 1.45,
								wordBreak: "break-all",
								textAlign: "center",
							}}
						>
							{workerPhoneUrl(qrWorker)}
						</code>
						<div className="row" style={{ display: "flex", gap: 10, width: "100%", justifyContent: "center" }}>
							<button
								type="button"
								className="btn primary"
								style={{ flex: 1, justifyContent: "center" }}
								onClick={() => void copyPhoneLink(qrWorker)}
							>
								<Copy size={15} aria-hidden="true" />
								Copy link
							</button>
							<button
								type="button"
								className="btn secondary"
								style={{ flex: 1, justifyContent: "center" }}
								onClick={() => revokePhone(qrWorker)}
							>
								<RotateCcw size={15} aria-hidden="true" />
								Revoke &amp; rotate
							</button>
						</div>
					</div>
				</Modal>
			)}
		</section>
	);
}
