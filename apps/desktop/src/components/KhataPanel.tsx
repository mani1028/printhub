import { useMemo, useState } from "react";
import {
	BookOpen,
	Check,
	Copy,
	IndianRupee,
	MessageCircle,
	Phone,
	Plus,
	Printer,
	ReceiptText,
	Search,
	UserPlus,
	Users,
	Wallet,
} from "lucide-react";
import { Modal } from "./Modal";
import { EmptyState } from "./PageWrap";
import {
	accountBalance,
	accountLastActivity,
	fmtRupee,
	formatLedgerStatement,
	roundMoney,
	totalOutstanding,
} from "../lib/khata";
import { useI18n } from "../i18n";
import type { KhataAccount, KhataEntry, Settings } from "../lib/types";
import { BulkKhataReminderModal, WhatsAppPromptModal } from "./WhatsAppPromptModal";
import { formatKhataReminderMessage, normalizeIndianMobile, openWhatsApp } from "../lib/whatsapp";

export interface KhataPanelProps {
	shopName: string;
	settings: Settings;
	accounts: KhataAccount[];
	entries: KhataEntry[];
	onAddAccount: (input: { name: string; phone?: string; notes?: string }) => KhataAccount;
	onUpdateAccountPhone: (accountId: string, phone: string) => void;
	onAddCharge: (input: { accountId: string; amount: number; reference?: string; note?: string }) => void;
	onRecordPayment: (input: { accountId: string; amount: number; method: "cash" | "upi"; note?: string }) => void;
	onFlash: (message: string) => void;
}

function fmtDateShort(ts: number): string {
	return new Date(ts).toLocaleDateString("en-IN", {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
}

function fmtDateTime(ts: number): string {
	return new Date(ts).toLocaleString("en-IN", {
		day: "2-digit",
		month: "short",
		hour: "2-digit",
		minute: "2-digit",
	});
}

export function KhataPanel({
	shopName,
	settings,
	accounts,
	entries,
	onAddAccount,
	onUpdateAccountPhone,
	onAddCharge,
	onRecordPayment,
	onFlash,
}: KhataPanelProps) {
	const { t } = useI18n();
	const [q, setQ] = useState("");
	const [filter, setFilter] = useState<"all" | "due" | "settled">("all");

	const [addOpen, setAddOpen] = useState(false);
	const [name, setName] = useState("");
	const [phone, setPhone] = useState("");
	const [notes, setNotes] = useState("");

	const [settleAcc, setSettleAcc] = useState<KhataAccount | null>(null);
	const [settleAmt, setSettleAmt] = useState("");
	const [settleMethod, setSettleMethod] = useState<"cash" | "upi">("upi");
	const [settleNote, setSettleNote] = useState("");

	const [chargeAcc, setChargeAcc] = useState<KhataAccount | null>(null);
	const [chargeAmt, setChargeAmt] = useState("");
	const [chargeRef, setChargeRef] = useState("");
	const [chargeNote, setChargeNote] = useState("");

	const [ledgerAccId, setLedgerAccId] = useState<string | null>(null);
	const [waRemind, setWaRemind] = useState<{ acc: KhataAccount; balance: number } | null>(null);
	const [bulkOpen, setBulkOpen] = useState(false);
	const ledgerAcc = useMemo(
		() => accounts.find((a) => a.id === ledgerAccId) ?? null,
		[accounts, ledgerAccId],
	);

	const monthStart = useMemo(() => {
		const d = new Date();
		d.setDate(1);
		d.setHours(0, 0, 0, 0);
		return d.getTime();
	}, []);

	const kpis = useMemo(() => {
		const outstanding = totalOutstanding(accounts, entries);
		let withDue = 0;
		for (const a of accounts) {
			if (accountBalance(entries, a.id) > 0) withDue += 1;
		}
		let monthCash = 0;
		let monthUpi = 0;
		for (const e of entries) {
			if (e.kind === "payment" && e.createdAt >= monthStart) {
				if (e.method === "upi") monthUpi += e.amount;
				else monthCash += e.amount;
			}
		}
		return {
			outstanding,
			withDue,
			totalAccounts: accounts.length,
			monthCollected: roundMoney(monthCash + monthUpi),
			monthCash: roundMoney(monthCash),
			monthUpi: roundMoney(monthUpi),
		};
	}, [accounts, entries, monthStart]);

	const rows = useMemo(() => {
		const query = q.trim().toLowerCase();
		return accounts
			.map((acc) => ({
				acc,
				balance: accountBalance(entries, acc.id),
				lastAt: accountLastActivity(acc, entries),
				entryCount: entries.filter((e) => e.accountId === acc.id).length,
			}))
			.filter((r) => {
				if (filter === "due" && r.balance <= 0) return false;
				if (filter === "settled" && r.balance > 0) return false;
				if (!query) return true;
				return (r.acc.name + " " + (r.acc.phone ?? "") + " " + (r.acc.notes ?? ""))
					.toLowerCase()
					.includes(query);
			})
			.sort((a, b) => {
				if ((a.balance > 0) !== (b.balance > 0)) return a.balance > 0 ? -1 : 1;
				return b.balance - a.balance || b.lastAt - a.lastAt;
			});
	}, [accounts, entries, q, filter]);


	const dueRows = useMemo(
		() =>
			accounts
				.map((acc) => ({ acc, balance: accountBalance(entries, acc.id) }))
				.filter((r) => r.balance > 0)
				.sort((a, b) => b.balance - a.balance),
		[accounts, entries],
	);

	const handleRemind = async (acc: KhataAccount, balance: number) => {
		const msg = formatKhataReminderMessage(settings, acc, balance);
		const norm = normalizeIndianMobile(acc.phone);
		if (!norm) {
			setWaRemind({ acc, balance });
			return;
		}
		const res = await openWhatsApp(norm, msg);
		if (!res.ok) {
			onFlash(res.error);
			return;
		}
		onFlash("Opened WhatsApp reminder for " + acc.name);
	};

	const openSettle = (acc: KhataAccount) => {
		const bal = accountBalance(entries, acc.id);
		setSettleAcc(acc);
		setSettleAmt(bal > 0 ? String(bal) : "");
		setSettleMethod("upi");
		setSettleNote("");
	};

	const openCharge = (acc: KhataAccount) => {
		setChargeAcc(acc);
		setChargeAmt("");
		setChargeRef("");
		setChargeNote("");
	};

	const handleCreateRegular = () => {
		const trimmed = name.trim();
		if (!trimmed) return;
		onAddAccount({
			name: trimmed,
			phone: phone.trim() || undefined,
			notes: notes.trim() || undefined,
		});
		setName("");
		setPhone("");
		setNotes("");
		setAddOpen(false);
	};

	const handleSettle = () => {
		if (!settleAcc) return;
		const amt = roundMoney(Number(settleAmt));
		if (!(amt > 0)) return;
		onRecordPayment({
			accountId: settleAcc.id,
			amount: amt,
			method: settleMethod,
			note: settleNote.trim() || undefined,
		});
		setSettleAcc(null);
	};

	const handleManualCharge = () => {
		if (!chargeAcc) return;
		const amt = roundMoney(Number(chargeAmt));
		if (!(amt > 0)) return;
		onAddCharge({
			accountId: chargeAcc.id,
			amount: amt,
			reference: chargeRef.trim() || undefined,
			note: chargeNote.trim() || "Walk-in copies / service",
		});
		setChargeAcc(null);
	};

	const ledgerRows = useMemo(() => {
		if (!ledgerAcc) return [];
		const chronological = entries
			.filter((e) => e.accountId === ledgerAcc.id)
			.sort((a, b) => a.createdAt - b.createdAt);
		let running = 0;
		const withBal = chronological.map((e) => {
			running = roundMoney(running + (e.kind === "charge" ? e.amount : -e.amount));
			return { entry: e, balanceAfter: running };
		});
		return withBal.reverse();
	}, [ledgerAcc, entries]);

	const handleCopyStatement = async (acc: KhataAccount) => {
		const text = formatLedgerStatement(shopName, acc, entries);
		try {
			await navigator.clipboard.writeText(text);
			onFlash("Copied statement for " + acc.name);
		} catch {
			onFlash("Could not access clipboard");
		}
	};

	const handlePrintStatement = (acc: KhataAccount) => {
		const text = formatLedgerStatement(shopName, acc, entries);
		const win = window.open("", "_blank", "width=640,height=780");
		if (!win) {
			window.print();
			return;
		}
		const esc = (s: string) =>
			s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
		win.document.write(
			"<!doctype html><html><head><title>Khata Statement — " +
				esc(acc.name) +
				"</title><style>body{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;padding:24px;color:#111;font-size:13px;line-height:1.6}pre{white-space:pre-wrap;margin:0}@media print{body{padding:12px}}</style></head><body><pre>" +
				esc(text) +
				"</pre></body></html>",
		);
		win.document.close();
		win.focus();
		win.print();
	};

	const settleCurrentBal = settleAcc ? accountBalance(entries, settleAcc.id) : 0;
	const settleParsed = roundMoney(Number(settleAmt) || 0);
	const settleRemaining = roundMoney(Math.max(0, settleCurrentBal - settleParsed));

	return (
		<div className="khata-panel">
			<div className="ph-kpis ph-kpis-3 khata-kpis">
				<div className={"card section-card khata-kpi-card" + (kpis.outstanding > 0 ? " is-due" : " is-clear")}>
					<div className="khata-kpi-top">
						<span className={"shift-ico " + (kpis.outstanding > 0 ? "tone-amber" : "tone-green")}><Wallet size={16} aria-hidden="true" /></span>
						<span className="muted small">{t("khata.totalDue")}</span>
					</div>
					<div className="ph-kpi-value">{fmtRupee(kpis.outstanding)}</div>
					<div className="small muted">
						{kpis.withDue > 0 ? t("khata.withDue", { due: kpis.withDue, paid: Math.max(0, kpis.totalAccounts - kpis.withDue) }) : t("khata.allPaid")}
					</div>
				</div>
				<div className="card section-card khata-kpi-card">
					<div className="khata-kpi-top">
						<span className="shift-ico tone-blue"><Users size={16} aria-hidden="true" /></span>
						<span className="muted small">{t("khata.title")}</span>
					</div>
					<div className="ph-kpi-value">{kpis.totalAccounts}</div>
					<div className="small muted">
						{kpis.withDue} with balance due · {kpis.totalAccounts - kpis.withDue} paid up
					</div>
				</div>
				<div className="card section-card khata-kpi-card">
					<div className="khata-kpi-top">
						<span className="shift-ico tone-green"><IndianRupee size={16} aria-hidden="true" /></span>
						<span className="muted small">{t("khata.receivedMonth")}</span>
					</div>
					<div className="ph-kpi-value">{fmtRupee(kpis.monthCollected)}</div>
					<div className="small muted">
						Cash {fmtRupee(kpis.monthCash)} · UPI {fmtRupee(kpis.monthUpi)}
					</div>
				</div>
			</div>

			<div className="toolbar ph-toolbar khata-toolbar">
				<div className="khata-search-box">
					<Search size={15} className="muted" aria-hidden="true" />
					<input
						aria-label="Search regulars"
						placeholder={t("common.search")}
						value={q}
						onChange={(e) => setQ(e.target.value)}
					/>
				</div>
				<select
					aria-label="Filter regulars"
					value={filter}
					onChange={(e) => setFilter(e.target.value as "all" | "due" | "settled")}
				>
					<option value="all">{t("common.all")}</option>
					<option value="due">With balance due</option>
					<option value="settled">Settled (₹0)</option>
				</select>
				<button
					type="button"
					className="btn small"
					onClick={() => setAddOpen(true)}
				>
					<UserPlus size={15} aria-hidden="true" />
					<span>{t("khata.addRegular")}</span>
				</button>
				{dueRows.length > 0 && (
					<button
						type="button"
						className="btn small wa-btn-outline"
						onClick={() => setBulkOpen(true)}
					>
						<MessageCircle size={14} aria-hidden="true" />
						<span>Remind all with dues ({dueRows.length})</span>
					</button>
				)}
			</div>

			<div className="card section-card khata-table-card">
				{accounts.length === 0 ? (
					<EmptyState
						title={t("khata.emptyRegulars")}
						hint={t("khata.emptyHint")}
					/>
				) : (
					<div className="table-wrap ph-table-wrap">
						<table className="data-table khata-table">
							<thead>
								<tr>
									<th>Regular</th>
									<th>Phone</th>
									<th>Last activity</th>
									<th className="num">Balance due</th>
									<th className="khata-actions-col">Actions</th>
								</tr>
							</thead>
							<tbody>
								{rows.map(({ acc, balance, lastAt, entryCount }) => (
									<tr key={acc.id}>
										<td>
											<strong>{acc.name}</strong>
											{acc.notes && <div className="small muted">{acc.notes}</div>}
										</td>
										<td className="small">
											{acc.phone ? (
												<span className="khata-phone"><Phone size={12} aria-hidden="true" /> {acc.phone}</span>
											) : (
												<span className="muted">—</span>
											)}
										</td>
										<td className="small muted">
											{fmtDateShort(lastAt)}
											<div>{entryCount} entr{entryCount === 1 ? "y" : "ies"}</div>
										</td>
										<td className="num">
											{balance > 0 ? (
												<span className="pill amber khata-bal-pill">{fmtRupee(balance)} due</span>
											) : (
												<span className="pill green khata-bal-pill">{t("khata.settled")}</span>
											)}
										</td>
																				<td className="khata-actions-col">
											<div className="khata-actions">
												{balance > 0 ? (
													<>
														<button
															type="button"
															className="btn small khata-settle-btn"
															aria-label={"Settle payment from " + acc.name}
															onClick={() => openSettle(acc)}
														>
															<IndianRupee size={13} aria-hidden="true" />
															<span>Settle</span>
														</button>
														<button
															type="button"
															className="btn small wa-btn-outline"
															aria-label={"Send WhatsApp reminder to " + acc.name}
															onClick={() => void handleRemind(acc, balance)}
														>
															<MessageCircle size={13} aria-hidden="true" />
															<span>Remind</span>
														</button>
													</>
												) : (
													<span className="khata-paid-chip" title="Nothing due">
														<Check size={13} aria-hidden="true" /> Paid
													</span>
												)}
												<button
													type="button"
													className="btn small secondary khata-charge-btn"
													aria-label={"Add charge for " + acc.name}
													onClick={() => openCharge(acc)}
												>
													<span>+ Charge</span>
												</button>
												<button
													type="button"
													className="btn small secondary khata-history-btn"
													aria-label={"History for " + acc.name}
													onClick={() => setLedgerAccId(acc.id)}
												>
													<BookOpen size={13} aria-hidden="true" />
													<span>History</span>
												</button>
											</div>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</div>

			<Modal open={addOpen} title="Add regular customer" onClose={() => setAddOpen(false)}>
				<div className="khata-form">
					<label className="field">
						<span>Name *</span>
						<input
							placeholder="e.g. Advocate Sharma, Sunrise Tuition Centre"
							value={name}
							onChange={(e) => setName(e.target.value)}
							onKeyDown={(e) => e.key === "Enter" && handleCreateRegular()}
							autoFocus
						/>
					</label>
					<label className="field">
						<span>Phone (optional)</span>
						<input
							placeholder="e.g. 98765 43210"
							value={phone}
							onChange={(e) => setPhone(e.target.value)}
						/>
					</label>
					<label className="field">
						<span>Note (optional)</span>
						<input
							placeholder="e.g. Settles every Saturday, Court complex"
							value={notes}
							onChange={(e) => setNotes(e.target.value)}
							onKeyDown={(e) => e.key === "Enter" && handleCreateRegular()}
						/>
					</label>
					<div className="row" style={{ justifyContent: "flex-end", marginTop: 8 }}>
						<button type="button" className="btn secondary" onClick={() => setAddOpen(false)}>Cancel</button>
						<button type="button" className="btn" disabled={!name.trim()} onClick={handleCreateRegular}>Save regular</button>
					</div>
				</div>
			</Modal>

			<Modal open={Boolean(settleAcc)} title={settleAcc ? "Record payment · " + settleAcc.name : "Record payment"} onClose={() => setSettleAcc(null)}>
				{settleAcc && (
					<div className="khata-form">
						<div className="khata-settle-summary">
							<span className="muted small">Current balance due</span>
							<strong>{fmtRupee(settleCurrentBal)}</strong>
						</div>
						<label className="field">
							<span>Amount received (₹)</span>
							<input
								type="number"
								min="1"
								step="any"
								value={settleAmt}
								onChange={(e) => setSettleAmt(e.target.value)}
								autoFocus
							/>
						</label>
						<div className="field">
							<span>Payment method</span>
							<div className="seg" role="group" aria-label="Settlement payment method">
								<button type="button" className={settleMethod === "cash" ? "on" : ""} onClick={() => setSettleMethod("cash")}>{t("common.cash")}</button>
								<button type="button" className={settleMethod === "upi" ? "on" : ""} onClick={() => setSettleMethod("upi")}>UPI</button>
							</div>
						</div>
						<label className="field">
							<span>Note (optional)</span>
							<input
								placeholder="e.g. Paid via GPay, partial settlement"
								value={settleNote}
								onChange={(e) => setSettleNote(e.target.value)}
								onKeyDown={(e) => e.key === "Enter" && handleSettle()}
							/>
						</label>
						<div className="small muted">
							Remaining balance after payment: <strong>{fmtRupee(settleRemaining)}</strong>
						</div>
						<div className="row" style={{ justifyContent: "flex-end", marginTop: 8 }}>
							<button type="button" className="btn secondary" onClick={() => setSettleAcc(null)}>Cancel</button>
							<button type="button" className="btn" disabled={!(settleParsed > 0)} onClick={handleSettle}>
								Confirm {settleMethod.toUpperCase()} payment
							</button>
						</div>
					</div>
				)}
			</Modal>

			<Modal open={Boolean(chargeAcc)} title={chargeAcc ? "Add manual charge · " + chargeAcc.name : "Add manual charge"} onClose={() => setChargeAcc(null)}>
				{chargeAcc && (
					<div className="khata-form">
						<p className="small muted" style={{ margin: 0 }}>
							Record walk-in photocopies, spiral binding or lamination without a QR job.
						</p>
						<label className="field">
							<span>Amount (₹) *</span>
							<input
								type="number"
								min="1"
								step="any"
								placeholder="e.g. 120"
								value={chargeAmt}
								onChange={(e) => setChargeAmt(e.target.value)}
								autoFocus
							/>
						</label>
						<label className="field">
							<span>Description</span>
							<input
								placeholder="e.g. 60 B&W xerox + spiral binding"
								value={chargeNote}
								onChange={(e) => setChargeNote(e.target.value)}
							/>
						</label>
						<label className="field">
							<span>Reference (optional)</span>
							<input
								placeholder="e.g. Walk-in, Slip #14"
								value={chargeRef}
								onChange={(e) => setChargeRef(e.target.value)}
								onKeyDown={(e) => e.key === "Enter" && handleManualCharge()}
							/>
						</label>
						<div className="row" style={{ justifyContent: "flex-end", marginTop: 8 }}>
							<button type="button" className="btn secondary" onClick={() => setChargeAcc(null)}>Cancel</button>
							<button type="button" className="btn" disabled={!(Number(chargeAmt) > 0)} onClick={handleManualCharge}>{t("khata.addCharge")}</button>
						</div>
					</div>
				)}
			</Modal>

			<Modal
				open={Boolean(ledgerAcc)}
				title={ledgerAcc ? ledgerAcc.name + " — History" : "History"}
				wide
				onClose={() => setLedgerAccId(null)}
			>
				{ledgerAcc && (
					<div className="khata-ledger">
						<div className="khata-ledger-head">
							<div>
								<div className="small muted">
									{ledgerAcc.phone ? ledgerAcc.phone : "No phone saved"}
									{ledgerAcc.notes ? " · " + ledgerAcc.notes : ""}
								</div>
								<div style={{ marginTop: 4 }}>
									{accountBalance(entries, ledgerAcc.id) > 0 ? (
										<span className="pill amber khata-bal-pill">
											Balance due: {fmtRupee(accountBalance(entries, ledgerAcc.id))}
										</span>
									) : (
										<span className="pill green khata-bal-pill">Settled · ₹0</span>
									)}
								</div>
							</div>
							<div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
								{accountBalance(entries, ledgerAcc.id) > 0 && (
									<button type="button" className="btn small" onClick={() => openSettle(ledgerAcc)}>
										<IndianRupee size={13} aria-hidden="true" /> Settle
									</button>
								)}
								<button type="button" className="btn small secondary" onClick={() => openCharge(ledgerAcc)}>
									<Plus size={13} aria-hidden="true" /> Charge
								</button>
								<button type="button" className="btn small secondary" onClick={() => void handleCopyStatement(ledgerAcc)}>
									<Copy size={13} aria-hidden="true" /> Copy statement
								</button>
								<button type="button" className="btn small secondary" onClick={() => handlePrintStatement(ledgerAcc)}>
									<Printer size={13} aria-hidden="true" /> Print
								</button>
							</div>
						</div>

						{ledgerRows.length === 0 ? (
							<div className="muted small" style={{ padding: "20px 0", textAlign: "center" }}>
								<ReceiptText size={20} style={{ opacity: 0.5, marginBottom: 6 }} />
								<div>No charges or payments recorded yet.</div>
							</div>
						) : (
							<div className="table-wrap ph-table-wrap" style={{ marginTop: 12 }}>
								<table className="data-table">
									<thead>
										<tr>
											<th>Date &amp; time</th>
											<th>Type</th>
											<th>Reference / Note</th>
											<th>Amount</th>
											<th>Balance</th>
										</tr>
									</thead>
									<tbody>
										{ledgerRows.map(({ entry, balanceAfter }) => (
											<tr key={entry.id}>
												<td className="small muted">{fmtDateTime(entry.createdAt)}</td>
												<td>
													{entry.kind === "charge" ? (
														<span className="pill amber">Charge</span>
													) : (
														<span className="pill green">Paid · {entry.method === "upi" ? "UPI" : "Cash"}</span>
													)}
												</td>
												<td className="small">
													{entry.reference && <strong>{entry.reference}</strong>}
													{entry.reference && entry.note && " · "}
													{entry.note || (!entry.reference ? <span className="muted">—</span> : null)}
												</td>
												<td>
													<strong className={entry.kind === "charge" ? "khata-due-txt" : "khata-paid-txt"}>
														{entry.kind === "charge" ? "+" : "-"}{fmtRupee(entry.amount)}
													</strong>
												</td>
												<td className="small"><strong>{fmtRupee(Math.max(0, balanceAfter))}</strong></td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						)}
					</div>
				)}
			</Modal>
			<WhatsAppPromptModal
				open={Boolean(waRemind)}
				title="Send Khata reminder on WhatsApp"
				recipientName={waRemind?.acc.name}
				initialPhone={waRemind?.acc.phone}
				message={waRemind ? formatKhataReminderMessage(settings, waRemind.acc, waRemind.balance) : ""}
				onSavePhone={(ph) => {
					if (waRemind) onUpdateAccountPhone(waRemind.acc.id, ph);
				}}
				onSent={() => {
					if (waRemind) onFlash("Opened WhatsApp reminder for " + waRemind.acc.name);
				}}
				onClose={() => setWaRemind(null)}
			/>

			<BulkKhataReminderModal
				open={bulkOpen}
				settings={settings}
				dueRows={dueRows}
				onSavePhone={onUpdateAccountPhone}
				onFlash={onFlash}
				onClose={() => setBulkOpen(false)}
			/>
		</div>
	);
}

export default KhataPanel;
