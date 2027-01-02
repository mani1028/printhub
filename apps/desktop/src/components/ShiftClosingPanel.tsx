import { useMemo, useState } from "react";
import {
	Clock,
	Banknote,
	BookUser,
	Download,
	Droplets,
	Layers,
	Printer,
	Smartphone,
	Wallet,
	Users,
} from "lucide-react";
import { fmtRupee, roundMoney } from "../lib/khata";
import { useI18n } from "../i18n";
import type { Job, KhataAccount, KhataEntry, Settings } from "../lib/types";
import { typingTotals, typingTotalsForJob, TYPING_SERVICE_ID, TYPING_SERVICE_NAME } from "../lib/typing";

export interface ShiftClosingPanelProps {
	settings: Settings;
	jobs: Job[];
	khataAccounts: KhataAccount[];
	khataEntries: KhataEntry[];
	onFlash: (message: string) => void;
}

function toLocalDateStr(d: Date): string {
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return y + "-" + m + "-" + day;
}

function parseLocalDateStart(dateStr: string): number {
	const [y, m, d] = dateStr.split("-").map(Number);
	if (!y || !m || !d) {
		const now = new Date();
		now.setHours(0, 0, 0, 0);
		return now.getTime();
	}
	return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}

function isPrinted(j: Job): boolean {
	return j.kind === "print" && j.status !== "cancelled" && j.status !== "failed";
}

function isBillable(j: Job): boolean {
	return j.status !== "cancelled" && j.amount > 0;
}

function csvEsc(v: unknown): string {
	const s = String(v ?? "");
	return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function ShiftClosingPanel({
	settings,
	jobs,
	khataAccounts,
	khataEntries,
	onFlash,
}: ShiftClosingPanelProps) {
	const { t } = useI18n();
	const todayStr = useMemo(() => toLocalDateStr(new Date()), []);
	const yesterdayStr = useMemo(() => {
		const d = new Date();
		d.setDate(d.getDate() - 1);
		return toLocalDateStr(d);
	}, []);

	const [dateStr, setDateStr] = useState(todayStr);

	const data = useMemo(() => {
		const start = parseLocalDateStart(dateStr);
		const end = start + 86400000;

		const dayJobs = jobs.filter(
			(j) => j.createdAt >= start && j.createdAt < end && j.status !== "cancelled",
		);
		const daySettlements = khataEntries.filter(
			(e) => e.kind === "payment" && e.createdAt >= start && e.createdAt < end,
		);
		const dayManualKhata = khataEntries.filter(
			(e) => e.kind === "charge" && !e.jobId && e.createdAt >= start && e.createdAt < end,
		);

		let jobCash = 0;
		let jobUpi = 0;
		let jobKhata = 0;
		let jobKhataCount = 0;
		let unpaidAmt = 0;
		let unpaidCount = 0;

		let bwPages = 0;
		let colourPages = 0;
		let inkSaverJobs = 0;
		let servicesRevenue = 0;
		let printJobCount = 0;
		let serviceJobCount = 0;

		const printerMap = new Map<
			string,
			{ name: string; jobs: number; pages: number; bwPages: number; colourPages: number }
		>();
		const roleByName = new Map<string, string>();
		for (const s of settings.staff ?? []) {
			roleByName.set(s.name.toLowerCase(), s.role);
		}
		const staffMap = new Map<
			string,
			{ name: string; role?: string; jobs: number; cash: number; upi: number; khata: number }
		>();

		for (const j of dayJobs) {
			if (j.kind === "print") printJobCount += 1;
			else {
				serviceJobCount += 1;
				servicesRevenue += j.amount;
			}
			if (j.requestedServices?.length) {
				for (const rs of j.requestedServices) servicesRevenue += rs.price;
			}

			if (isPrinted(j)) {
				const totalP = j.pages * (j.options?.copies ?? 1);
				const isCol = j.options?.colour === "colour";
				if (isCol) colourPages += totalP;
				else bwPages += totalP;

				const pName = (j.assignedPrinter || "").trim() || "Counter / Default printer";
				const pRow = printerMap.get(pName) ?? {
					name: pName,
					jobs: 0,
					pages: 0,
					bwPages: 0,
					colourPages: 0,
				};
				pRow.jobs += 1;
				pRow.pages += totalP;
				if (isCol) pRow.colourPages += totalP;
				else pRow.bwPages += totalP;
				printerMap.set(pName, pRow);
			}

			if ((j.inkSaverCount ?? 0) > 0 || Boolean(j.inkSaverMode)) {
				inkSaverJobs += 1;
			}

			const staffName = (j.actedByStaffName || "").trim() || "Counter / Owner";
			const staffKey = staffName.toLowerCase();
			const sRow = staffMap.get(staffKey) ?? {
				name: staffName,
				role: roleByName.get(staffKey),
				jobs: 0,
				cash: 0,
				upi: 0,
				khata: 0,
			};
			sRow.jobs += 1;

			if (isBillable(j)) {
				if (j.paid) {
					if (j.paymentMethod === "upi") {
						jobUpi += j.amount;
						sRow.upi += j.amount;
					} else if (j.paymentMethod === "khata") {
						jobKhata += j.amount;
						jobKhataCount += 1;
						sRow.khata += j.amount;
					} else {
						jobCash += j.amount;
						sRow.cash += j.amount;
					}
				} else {
					unpaidAmt += j.amount;
					unpaidCount += 1;
				}
			}
			staffMap.set(staffKey, sRow);
		}

		let khataSettleCash = 0;
		let khataSettleUpi = 0;
		for (const e of daySettlements) {
			if (e.method === "upi") khataSettleUpi += e.amount;
			else khataSettleCash += e.amount;
		}

		let manualKhataAmt = 0;
		for (const e of dayManualKhata) {
			manualKhataAmt += e.amount;
		}

		const cashTotal = roundMoney(jobCash + khataSettleCash);
		const upiTotal = roundMoney(jobUpi + khataSettleUpi);
		const khataTotal = roundMoney(jobKhata + manualKhataAmt);
		const khataCount = jobKhataCount + dayManualKhata.length;
		const drawerTotal = roundMoney(cashTotal + upiTotal);
		const totalPages = bwPages + colourPages;

		const printers = [...printerMap.values()].sort((a, b) => b.pages - a.pages || b.jobs - a.jobs);
		const staff = [...staffMap.values()].sort(
			(a, b) => b.cash + b.upi + b.khata - (a.cash + a.upi + a.khata) || b.jobs - a.jobs,
		);

		return {
			dayJobs,
			daySettlements,
			dayManualKhata,
			jobCash: roundMoney(jobCash),
			jobUpi: roundMoney(jobUpi),
			khataSettleCash: roundMoney(khataSettleCash),
			khataSettleUpi: roundMoney(khataSettleUpi),
			cashTotal,
			upiTotal,
			drawerTotal,
			khataTotal,
			khataCount,
			unpaidAmt: roundMoney(unpaidAmt),
			unpaidCount,
			totalJobs: dayJobs.length,
			printJobCount,
			serviceJobCount,
			totalPages,
			bwPages,
			colourPages,
			inkSaverJobs,
			servicesRevenue: roundMoney(servicesRevenue),
			typing: typingTotals(dayJobs),
			printers,
			staff,
		};
	}, [dateStr, jobs, khataEntries, settings.staff]);

	const accountNameById = useMemo(() => {
		const m = new Map<string, string>();
		for (const a of khataAccounts) m.set(a.id, a.name);
		return m;
	}, [khataAccounts]);

	const displayDate = useMemo(() => {
		const ts = parseLocalDateStart(dateStr);
		return new Date(ts).toLocaleDateString("en-IN", {
			weekday: "short",
			day: "numeric",
			month: "short",
			year: "numeric",
		});
	}, [dateStr]);

	const handleExportCsv = () => {
		const lines: string[] = [
			["PrintHub Shift Closing Summary", settings.shopName || "PrintHub Shop", dateStr].map(csvEsc).join(","),
			"",
			"Metric,Value"
			,
			["Cash Collected (₹)", data.cashTotal].map(csvEsc).join(","),
			["  Cash from Jobs (₹)", data.jobCash].map(csvEsc).join(","),
			["  Cash from Khata Settlements (₹)", data.khataSettleCash].map(csvEsc).join(","),
			["UPI Collected (₹)", data.upiTotal].map(csvEsc).join(","),
			["  UPI from Jobs (₹)", data.jobUpi].map(csvEsc).join(","),
			["  UPI from Khata Settlements (₹)", data.khataSettleUpi].map(csvEsc).join(","),
			["Total Collected (Cash + UPI) (₹)", data.drawerTotal].map(csvEsc).join(","),
			["Charged to Khata (₹)", data.khataTotal].map(csvEsc).join(","),
			["Unpaid / Pending Jobs", data.unpaidCount].map(csvEsc).join(","),
			["Unpaid / Pending Amount (₹)", data.unpaidAmt].map(csvEsc).join(","),
			["Total Jobs", data.totalJobs].map(csvEsc).join(","),
			["Total Pages Printed", data.totalPages].map(csvEsc).join(","),
			["B&W Pages", data.bwPages].map(csvEsc).join(","),
			["Colour Pages", data.colourPages].map(csvEsc).join(","),
			["Ink Saver Jobs", data.inkSaverJobs].map(csvEsc).join(","),
			["Services Revenue (₹)", data.servicesRevenue].map(csvEsc).join(","),
			["Typing / DTP Jobs", data.typing.jobs].map(csvEsc).join(","),
			["Typing / DTP Pages", data.typing.pages].map(csvEsc).join(","),
			["Typing / DTP Revenue (₹)", data.typing.amount].map(csvEsc).join(","),
			"",
			"Itemized Jobs"
			,
			"Time,Token,Job,Kind,Status,Pages,Colour,Printer,Staff,Amount (₹),Payment,Typing / DTP (₹),Typing / DTP Notes"
		];
		for (const j of data.dayJobs) {
			const payLabel = j.paid
				? j.paymentMethod === "khata"
					? "Khata (" + (j.khataAccountName || "Regular") + ")"
					: (j.paymentMethod || "cash").toUpperCase()
				: "UNPAID";
			lines.push(
				[
					new Date(j.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
					j.token,
					j.title,
					j.kind,
					j.status,
					j.kind === "print" ? j.pages * (j.options?.copies ?? 1) : j.pages,
					j.kind === "print" ? (j.options?.colour === "colour" ? "Colour" : "B&W") : "-",
					j.assignedPrinter || "Counter / Default printer",
					j.actedByStaffName || "Counter / Owner",
					j.amount,
					payLabel,
					typingTotalsForJob(j).amount,
					(j.walkInItems ?? []).filter((it) => it.serviceId === TYPING_SERVICE_ID && it.note).map((it) => it.note).join("; "),
				]
					.map(csvEsc)
					.join(","),
			);
		}
		if (data.daySettlements.length > 0) {
			lines.push("", "Khata Settlements", "Time,Regular,Method,Amount (₹),Note");
			for (const e of data.daySettlements) {
				lines.push(
					[
						new Date(e.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
						accountNameById.get(e.accountId) || "Regular",
						(e.method || "cash").toUpperCase(),
						e.amount,
						e.note || "",
					]
						.map(csvEsc)
						.join(","),
				);
			}
		}
		const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
		const a = document.createElement("a");
		a.href = URL.createObjectURL(blob);
		a.download = "printhub-shift-" + dateStr + ".csv";
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
		onFlash("Exported printhub-shift-" + dateStr + ".csv");
	};

	const handlePrintReport = () => {
		window.print();
	};

	const isToday = dateStr === todayStr;
	const bwPct = data.totalPages > 0 ? Math.round((data.bwPages / data.totalPages) * 100) : 0;
	const colPct = data.totalPages > 0 ? 100 - bwPct : 0;

	return (
		<div className="shift-panel">
			<div className="toolbar ph-toolbar shift-toolbar no-print">
				<div className="shift-date-group">
					<div className="shift-date-input-wrap">
						<input
							type="date"
							aria-label="Shift closing date"
							value={dateStr}
							max={todayStr}
							onChange={(e) => e.target.value && setDateStr(e.target.value)}
						/>
					</div>
					<div className="shift-quick-pills" role="group" aria-label="Quick shift date">
						<button
							type="button"
							className={"shift-pill" + (dateStr === todayStr ? " on" : "")}
							onClick={() => setDateStr(todayStr)}
						>{t("common.today")}</button>
						<button
							type="button"
							className={"shift-pill" + (dateStr === yesterdayStr ? " on" : "")}
							onClick={() => setDateStr(yesterdayStr)}
						>{t("shift.yesterday")}</button>
					</div>
					<span className="shift-day-label small muted">{displayDate}</span>
				</div>
				<div className="row shift-export-group">
					<button type="button" className="btn small secondary" onClick={handleExportCsv}>
						<Download size={14} aria-hidden="true" />
						<span>Export CSV</span>
					</button>
					<button type="button" className="btn small" onClick={handlePrintReport}>
						<Printer size={14} aria-hidden="true" />
						<span>{t("shift.printSavePdf")}</span>
					</button>
				</div>
			</div>

			{/* Printable Z-report header (shown in print) */}
			<div className="shift-print-header">
				<div>
					<h1>{settings.shopName || "PrintHub Shop"} — Shift Closing Z-Report</h1>
					<div>Shift date: <strong>{displayDate}</strong> ({dateStr})</div>
				</div>
				<div className="small muted">
					Printed {new Date().toLocaleString("en-IN")}
				</div>
			</div>

			{/* Money summary: Total collected leads, then Cash / UPI / Khata / Unpaid */}
			<div className="card section-card shift-summary">
				<div className="shift-sum-cell shift-sum-total">
					<div className="shift-sum-top">
						<span className="shift-ico tone-blue"><Wallet size={16} aria-hidden="true" /></span>
						<span className="shift-sum-label">{t("shift.totalCollectedToday")}</span>
					</div>
					<div className="shift-sum-value shift-total-value">{fmtRupee(data.drawerTotal)}</div>
					<div className="shift-sum-sub">Cash {fmtRupee(data.cashTotal)} + UPI {fmtRupee(data.upiTotal)}</div>
				</div>

				<div className="shift-sum-cell shift-kpi cash">
					<div className="shift-sum-top">
						<span className="shift-ico tone-green"><Banknote size={16} aria-hidden="true" /></span>
						<span className="shift-sum-label">Cash</span>
					</div>
					<div className="shift-sum-value ph-kpi-value">{fmtRupee(data.cashTotal)}</div>
					<div className="shift-sum-sub">
						{data.khataSettleCash > 0
							? fmtRupee(data.jobCash) + " bills · " + fmtRupee(data.khataSettleCash) + " Khata"
							: t("shift.cashInDrawer")}
					</div>
				</div>

				<div className="shift-sum-cell shift-kpi upi">
					<div className="shift-sum-top">
						<span className="shift-ico tone-blue"><Smartphone size={16} aria-hidden="true" /></span>
						<span className="shift-sum-label">UPI</span>
					</div>
					<div className="shift-sum-value ph-kpi-value">{fmtRupee(data.upiTotal)}</div>
					<div className="shift-sum-sub">
						{data.khataSettleUpi > 0
							? fmtRupee(data.jobUpi) + " print · " + fmtRupee(data.khataSettleUpi) + " Khata"
							: t("shift.receivedUpi")}
					</div>
				</div>

				<div className="shift-sum-cell shift-kpi khata">
					<div className="shift-sum-top">
						<span className="shift-ico tone-violet"><BookUser size={16} aria-hidden="true" /></span>
						<span className="shift-sum-label">{t("shift.addedKhata")}</span>
					</div>
					<div className="shift-sum-value ph-kpi-value">{fmtRupee(data.khataTotal)}</div>
					<div className="shift-sum-sub">
						{data.khataCount > 0
							? data.khataCount + (data.khataCount === 1 ? " bill on credit" : " bills on credit")
							: t("shift.noCreditBills")}
					</div>
				</div>

				<div className={"shift-sum-cell shift-kpi unpaid" + (data.unpaidCount > 0 ? " has-unpaid" : " is-clear")}>
					<div className="shift-sum-top">
						<span className={"shift-ico " + (data.unpaidCount > 0 ? "tone-amber" : "tone-green")}><Clock size={16} aria-hidden="true" /></span>
						<span className="shift-sum-label">{t("shift.stillUnpaid")}</span>
					</div>
					<div className="shift-sum-value ph-kpi-value">{fmtRupee(data.unpaidAmt)}</div>
					<div className="shift-sum-sub">
						{data.unpaidCount > 0
							? data.unpaidCount + (data.unpaidCount === 1 ? " bill left" : " bills left")
							: t("shift.allPaid")}
					</div>
				</div>
			</div>

			{/* Today's printing */}
			<div className="card section-card shift-volume-card">
				<div className="spread shift-volume-head">
					<h2 className="card-title">{t("shift.todayPrinting")}</h2>
					{data.totalPages > 0 && (
						<div className="shift-mix-legend small">
							<span className="shift-dot bw" /> B&amp;W {data.bwPages} ({bwPct}%)
							<span className="shift-dot col" style={{ marginLeft: 12 }} /> Colour {data.colourPages} ({colPct}%)
						</div>
					)}
				</div>

				<div className="shift-volume-grid">
					<div className="shift-stat">
						<div className="shift-stat-label">{t("reports.jobs")}</div>
						<div className="shift-stat-val">{data.totalJobs}</div>
						<div className="small muted">{data.printJobCount} print · {data.serviceJobCount} {data.serviceJobCount === 1 ? "service" : "services"}</div>
					</div>
					<div className="shift-stat">
						<div className="shift-stat-label"><Layers size={14} aria-hidden="true" /> Pages printed</div>
						<div className="shift-stat-val">{data.totalPages}</div>
						<div className="small muted">{data.bwPages} B&amp;W · {data.colourPages} Colour</div>
					</div>
					<div className="shift-stat">
						<div className="shift-stat-label"><Droplets size={14} aria-hidden="true" /> Ink Saver jobs</div>
						<div className="shift-stat-val">{data.inkSaverJobs}</div>
						<div className="small muted">{t("shift.savedInk")}</div>
					</div>
					<div className="shift-stat">
						<div className="shift-stat-label">{t("shift.extraServices")}</div>
						<div className="shift-stat-val">{fmtRupee(data.servicesRevenue)}</div>
						<div className="small muted">{t("shift.extraServicesHint")}</div>
					</div>
					<div className="shift-stat" data-testid="shift-typing">
						<div className="shift-stat-label">{t("typing.title")}</div>
						<div className="shift-stat-val">{fmtRupee(data.typing.amount)}</div>
						<div className="small muted">{t("typing.shiftSummary", { jobs: data.typing.jobs, pages: data.typing.pages })}</div>
					</div>
				</div>

				{data.totalPages > 0 && (
					<div className="shift-mix-bar" aria-label={"B&W " + bwPct + "% vs Colour " + colPct + "%"}>
						<span className="shift-mix-bw" style={{ width: bwPct + "%" }} />
						<span className="shift-mix-col" style={{ width: colPct + "%" }} />
					</div>
				)}
			</div>

			{/* Side-by-side Breakdowns */}
			<div className="grid two shift-breakdowns">
				<div className="card section-card">
					<div className="shift-card-head">
						<span className="shift-ico sm tone-slate"><Printer size={15} aria-hidden="true" /></span>
						<h2 className="card-title">{t("shift.byPrinter")}</h2>
					</div>
					{data.printers.length === 0 ? (
						<p className="muted small" style={{ margin: "12px 0 0" }}>{t("shift.noPrintedFor")} {displayDate}.</p>
					) : (
						<div className="table-wrap ph-table-wrap shift-table-wrap">
							<table className="data-table shift-table">
								<thead>
									<tr>
										<th>Printer</th>
										<th className="num">Jobs</th>
										<th className="num">Pages</th>
										<th className="num">B&amp;W / Colour</th>
									</tr>
								</thead>
								<tbody>
									{data.printers.map((p) => (
										<tr key={p.name}>
											<td><strong>{p.name}</strong></td>
											<td className="num">{p.jobs}</td>
											<td className="num"><strong>{p.pages}</strong></td>
											<td className="num small muted nowrap">{p.bwPages} B&amp;W · {p.colourPages} Colour</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
				</div>

				<div className="card section-card">
					<div className="shift-card-head">
						<span className="shift-ico sm tone-slate"><Users size={15} aria-hidden="true" /></span>
						<h2 className="card-title">{t("shift.byStaff")}</h2>
					</div>
					{data.staff.length === 0 ? (
						<p className="muted small" style={{ margin: "12px 0 0" }}>{t("shift.noStaffFor")} {displayDate}.</p>
					) : (
						<div className="table-wrap ph-table-wrap shift-table-wrap">
							<table className="data-table shift-table">
								<thead>
									<tr>
										<th>Staff</th>
										<th className="num">Jobs</th>
										<th className="num">Cash</th>
										<th className="num">UPI</th>
										<th className="num">Khata</th>
									</tr>
								</thead>
								<tbody>
									{data.staff.map((s) => (
										<tr key={s.name}>
											<td className="nowrap">
												<strong>{s.name}</strong>
												{s.role && (
													<span className="pill muted shift-role-pill">{s.role}</span>
												)}
											</td>
											<td className="num">{s.jobs}</td>
											<td className="num">{fmtRupee(s.cash)}</td>
											<td className="num">{fmtRupee(s.upi)}</td>
											<td className="num">{fmtRupee(s.khata)}</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
				</div>
			</div>

			{/* Printable shift handover signature block */}
			<div className="shift-print-signoff">
				<div className="shift-sign-col">
					<div className="shift-sign-line" />
					<div className="small muted">Prepared by (Counter Staff)</div>
				</div>
				<div className="shift-sign-col">
					<div className="shift-sign-line" />
					<div className="small muted">Verified by (Shop Owner / Handover)</div>
				</div>
			</div>
		</div>
	);
}

export default ShiftClosingPanel;
