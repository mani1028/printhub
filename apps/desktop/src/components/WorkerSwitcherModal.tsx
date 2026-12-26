import { useState } from "react";
import { Modal } from "./Modal";
import { hubVerifyPin, type HubPublicStaff } from "../lib/hubClient";
import type { StaffMember, StaffRole } from "../lib/types";

export type ActiveWorker = {
	id: string;
	name: string;
	role: StaffRole;
};

const ROLE_LABEL: Record<StaffRole, string> = {
	owner: "Owner",
	cashier: "Cashier",
	operator: "Operator",
};

export function WorkerSwitcherModal({
	workers,
	active,
	isStation,
	hubUrl,
	hubToken,
	onSelect,
	onClose,
}: {
	workers: (StaffMember | HubPublicStaff)[];
	active: ActiveWorker | null;
	isStation: boolean;
	hubUrl?: string;
	hubToken?: string;
	onSelect: (w: ActiveWorker) => void;
	onClose: () => void;
}) {
	const [selectedId, setSelectedId] = useState(active?.id ?? "");
	const [pin, setPin] = useState("");
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);

	const activeList = workers.filter((w) => w.active);

	const submit = async () => {
		const cleanPin = pin.replace(/\D/g, "").slice(0, 4);
		if (cleanPin.length !== 4) {
			setError("Enter your 4-digit PIN.");
			return;
		}
		setError("");
		setBusy(true);
		try {
			if (isStation && hubUrl && hubToken) {
				const verified = await hubVerifyPin(
					hubUrl,
					hubToken,
					cleanPin,
					selectedId || undefined,
				);
				onSelect({
					id: verified.id,
					name: verified.name,
					role: verified.role,
				});
				onClose();
				return;
			}
			const match = activeList.find(
				(w) =>
					"pin" in w &&
					w.pin === cleanPin &&
					(!selectedId || w.id === selectedId),
			);
			if (!match) {
				setError("Wrong PIN. Try again.");
				return;
			}
			onSelect({ id: match.id, name: match.name, role: match.role });
			onClose();
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not verify PIN.");
		} finally {
			setBusy(false);
		}
	};

	return (
		<Modal open title="Switch active worker" onClose={onClose} wide={false}>
			<div className="stack" style={{ gap: 12 }}>
				<p className="muted small" style={{ margin: 0 }}>
					Enter your 4-digit PIN so prints and cash/UPI collections on this PC are logged under your name.
				</p>
				<label className="field">
					<span className="field-name">Worker</span>
					<select
						value={selectedId}
						onChange={(e) => setSelectedId(e.target.value)}
					>
						<option value="">Match automatically by PIN</option>
						{activeList.map((w) => (
							<option key={w.id} value={w.id}>
								{w.name} ({ROLE_LABEL[w.role]})
							</option>
						))}
					</select>
				</label>
				<label className="field">
					<span className="field-name">4-digit PIN</span>
					<input
						type="password"
						inputMode="numeric"
						maxLength={4}
						value={pin}
						onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
						onKeyDown={(e) => {
							if (e.key === "Enter") void submit();
						}}
						placeholder="••••"
						autoFocus
					/>
				</label>
				{error && (
					<p className="small" style={{ color: "var(--danger, #b91c1c)", margin: 0 }}>
						{error}
					</p>
				)}
				<div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
					<button type="button" className="btn secondary" onClick={onClose}>
						Cancel
					</button>
					<button
						type="button"
						className="btn primary"
						disabled={busy}
						onClick={() => void submit()}
					>
						{busy ? "Checking…" : "Switch worker"}
					</button>
				</div>
			</div>
		</Modal>
	);
}
