import { useEffect, useMemo, useRef, useState } from "react";
import { BookUser, Plus } from "lucide-react";
import { accountBalance, fmtRupee } from "../lib/khata";
import type { KhataAccount, KhataEntry } from "../lib/types";

export interface KhataPickerButtonProps {
	accounts: KhataAccount[];
	entries: KhataEntry[];
	amount: number;
	token: string;
	variant?: "request" | "billing";
	label?: string;
	onCharge: (accountId: string) => void;
	onQuickCreateAndCharge: (input: { name: string; phone?: string }) => void;
}

export function KhataPickerButton({
	accounts,
	entries,
	amount,
	token,
	variant = "request",
	label,
	onCharge,
	onQuickCreateAndCharge,
}: KhataPickerButtonProps) {
	const [open, setOpen] = useState(false);
	const [q, setQ] = useState("");
	const [adding, setAdding] = useState(false);
	const [newName, setNewName] = useState("");
	const [newPhone, setNewPhone] = useState("");
	const wrapRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!open) return;
		const onDocClick = (e: MouseEvent) => {
			if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
				setOpen(false);
			}
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") setOpen(false);
		};
		document.addEventListener("mousedown", onDocClick);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("mousedown", onDocClick);
			document.removeEventListener("keydown", onKey);
		};
	}, [open]);

	const filtered = useMemo(() => {
		const query = q.trim().toLowerCase();
		return accounts
			.filter((a) => !query || (a.name + ' ' + (a.phone ?? '')).toLowerCase().includes(query))
			.slice(0, 8);
	}, [accounts, q]);

	const handleToggle = () => {
		setOpen((v) => {
			const next = !v;
			if (next) {
				setQ("");
				setAdding(accounts.length === 0);
				setNewName("");
				setNewPhone("");
			}
			return next;
		});
	};

	const submitQuickNew = () => {
		const trimmed = newName.trim();
		if (!trimmed) return;
		onQuickCreateAndCharge({ name: trimmed, phone: newPhone.trim() || undefined });
		setOpen(false);
	};

	return (
		<div className="khata-picker-wrap" ref={wrapRef}>
			<button
				type="button"
				className={variant === "billing" ? "btn small secondary khata-trigger-btn" : "request-pay-btn khata"}
				aria-expanded={open}
				aria-haspopup="dialog"
				aria-label={label ? label + " · " + token : "Charge " + fmtRupee(amount) + " to Khata for " + token}
				onClick={handleToggle}
			>
				<BookUser size={13} aria-hidden="true" />
				<span>{label ?? "Khata"}</span>
			</button>
			{open && (
				<div className="khata-popover" role="dialog" aria-label={"Charge " + token + " to Khata"}>
					<div className="khata-popover-head">
						<strong>Charge {fmtRupee(amount)}</strong>
						<span className="muted small">{token}</span>
					</div>
					{!adding ? (
						<>
							{accounts.length > 4 && (
								<input
									className="khata-popover-search"
									placeholder="Filter regular…"
									value={q}
									onChange={(e) => setQ(e.target.value)}
									autoFocus
								/>
							)}
							<div className="khata-popover-list">
								{filtered.map((acc) => {
									const bal = accountBalance(entries, acc.id);
									return (
										<button
											key={acc.id}
											type="button"
											className="khata-popover-item"
											onClick={() => {
												onCharge(acc.id);
												setOpen(false);
											}}
										>
											<span className="khata-popover-name">
												<strong>{acc.name}</strong>
												{acc.phone && <span className="muted small">{acc.phone}</span>}
											</span>
											<span className={"small " + (bal > 0 ? "khata-due-txt" : "muted")}>
												{bal > 0 ? fmtRupee(bal) : "₹0"}
											</span>
										</button>
									);
								})}
								{filtered.length === 0 && (
									<div className="muted small" style={{ padding: "8px 6px" }}>No matching regular</div>
								)}
							</div>
							<button
								type="button"
								className="khata-popover-new"
								onClick={() => setAdding(true)}
							>
								<Plus size={13} aria-hidden="true" />
								<span>New regular</span>
							</button>
						</>
					) : (
						<div className="khata-popover-form">
							<input
								placeholder="Regular name (e.g. Advocate Sharma)"
								value={newName}
								onChange={(e) => setNewName(e.target.value)}
								onKeyDown={(e) => e.key === "Enter" && submitQuickNew()}
								autoFocus
							/>
							<input
								placeholder="Phone (optional)"
								value={newPhone}
								onChange={(e) => setNewPhone(e.target.value)}
								onKeyDown={(e) => e.key === "Enter" && submitQuickNew()}
							/>
							<div className="row" style={{ gap: 6 }}>
								<button
									type="button"
									className="btn small"
									disabled={!newName.trim()}
									onClick={submitQuickNew}
								>
									Save &amp; charge
								</button>
								{accounts.length > 0 && (
									<button
										type="button"
										className="btn small secondary"
										onClick={() => setAdding(false)}
									>
										Back
									</button>
								)}
							</div>
						</div>
					)}
				</div>
			)}
		</div>
	);
}
