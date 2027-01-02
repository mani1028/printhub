import { useMemo, useState } from "react";
import { BarChart3, Download, Printer } from "lucide-react";
import { useI18n } from "../i18n";
import {
	computeOwnerReport,
	renderOwnerReportA4Html,
	reportToCsv,
	type ReportRange,
} from "../lib/reports";
import type { Job, Settings } from "../lib/types";
import { reportTypingMapping } from "../lib/typing";

interface Props {
	jobs: Job[];
	settings: Settings;
}

export default function OwnerReportsPanel({ jobs, settings }: Props) {
	const { t } = useI18n();
	const [range, setRange] = useState<ReportRange>("today");
	const todayStr = new Date().toISOString().slice(0, 10);
	const [customStart, setCustomStart] = useState(todayStr);
	const [customEnd, setCustomEnd] = useState(todayStr);

	const report = useMemo(() => {
		const mapped = jobs.map((j) => ({
			id: j.id,
			createdAt: j.createdAt,
			status: j.status,
			amount: j.amount,
			paid: j.paid,
			paymentMethod: j.paymentMethod,
			title: j.title,
			kind: j.walkInItems?.length ? "walkin" : j.kind,
			...reportTypingMapping(j),
			gstInvoice: j.gstInvoice,
		}));
		return computeOwnerReport(mapped, range, { customStart, customEnd });
	}, [jobs, range, customStart, customEnd]);

	const activeHours = useMemo(() => {
		const slice = report.busiestHours.slice(7, 23); // 7 AM to 10 PM shop hours
		const maxCount = Math.max(1, ...slice.map((h) => h.count));
		return { slice, maxCount };
	}, [report]);

	const exportCsv = () => {
		const csv = reportToCsv(report);
		const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `printhub-report-${range}-${todayStr}.csv`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	};

	const printA4 = () => {
		const html = renderOwnerReportA4Html(report, settings.shopName || "PrintHub Shop");
		const win = window.open("", "_blank", "width=880,height=900");
		if (!win) return;
		win.document.open();
		win.document.write(html);
		win.document.close();
		setTimeout(() => win.print(), 250);
	};

	return (
		<div className="ph-reports" id="owner-reports-panel">
			<div className="ph-reports-bar">
				<div className="ph-growth-title-wrap">
					<BarChart3 size={18} />
					<div>
						<h3 className="st-h">{t("reports.title")}</h3>
						<p className="st-sub">{t("reports.subtitle")}</p>
					</div>
				</div>
				<div className="ph-btn-row">
					<button type="button" className="btn btn-sec" onClick={exportCsv}>
						<Download size={14} />
						{t("reports.exportCsv")}
					</button>
					<button type="button" className="btn btn-pri" onClick={printA4}>
						<Printer size={14} />
						{t("reports.printA4")}
					</button>
				</div>
			</div>

			<div className="ph-range-bar">
				{(["today", "week", "month", "custom"] as ReportRange[]).map((r) => (
					<button
						key={r}
						type="button"
						className={"ph-range-btn" + (range === r ? " on" : "")}
						onClick={() => setRange(r)}
					>
						{t(`reports.range.${r}`)}
					</button>
				))}
				{range === "custom" && (
					<div className="ph-custom-dates">
						<input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} />
						<span>–</span>
						<input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} />
					</div>
				)}
			</div>

			<div className="ph-kpi-grid">
				<div className="ph-kpi">
					<span>{t("reports.totalEarnings")}</span>
					<strong>₹{report.totalRevenue.toFixed(2)}</strong>
				</div>
				<div className="ph-kpi">
					<span>{t("reports.jobsCount")}</span>
					<strong>{report.totalJobs}</strong>
				</div>
				<div className="ph-kpi">
					<span>{t("reports.cash")}</span>
					<strong>₹{report.paymentSplit.cash.toFixed(2)}</strong>
				</div>
				<div className="ph-kpi">
					<span>{t("reports.upi")}</span>
					<strong>₹{report.paymentSplit.upi.toFixed(2)}</strong>
				</div>
				<div className="ph-kpi">
					<span>{t("reports.khata")}</span>
					<strong>₹{report.paymentSplit.khata.toFixed(2)}</strong>
				</div>
			</div>

			<div className="ph-reports-grid">
				<div className="st-card">
					<h4 className="ph-sub-h">{t("reports.byService")}</h4>
					{report.byService.length === 0 ? (
						<p className="ph-muted-note">{t("reports.empty")}</p>
					) : (
						<table className="ph-tbl">
							<thead>
								<tr>
									<th>{t("reports.service")}</th>
									<th className="r">{t("reports.count")}</th>
									<th className="r">{t("reports.earnings")}</th>
								</tr>
							</thead>
							<tbody>
								{report.byService.map((row) => (
									<tr key={row.name}>
										<td>{row.name}</td>
										<td className="r">{row.count}</td>
										<td className="r">₹{row.revenue.toFixed(2)}</td>
									</tr>
								))}
							</tbody>
						</table>
					)}
				</div>

				<div className="st-card">
					<h4 className="ph-sub-h">{t("reports.busiestHours")}</h4>
					<div className="ph-bar-chart" role="img" aria-label={t("reports.busiestHours")}>
						{activeHours.slice.map((h) => {
							const pct = Math.round((h.count / activeHours.maxCount) * 100);
							return (
								<div key={h.hour} className="ph-bar-col" title={`${h.label}: ${h.count} jobs · ₹${h.revenue.toFixed(0)}`}>
									<div className="ph-bar-track">
										<div className="ph-bar-fill" style={{ height: `${h.count > 0 ? Math.max(10, pct) : 0}%` }} />
									</div>
									<span className="ph-bar-lbl">{h.label}</span>
								</div>
							);
						})}
					</div>
				</div>
			</div>

			{report.gstSummary.invoiceCount > 0 && (
				<div className="st-card" style={{ marginTop: 14 }}>
					<h4 className="ph-sub-h">
						{t("reports.gstSummary")} ({report.gstSummary.invoiceCount})
					</h4>
					<div className="ph-kpi-grid">
						<div className="ph-kpi">
							<span>{t("gst.taxableValue")}</span>
							<strong>₹{report.gstSummary.taxableTotal.toFixed(2)}</strong>
						</div>
						<div className="ph-kpi">
							<span>CGST</span>
							<strong>₹{report.gstSummary.cgstTotal.toFixed(2)}</strong>
						</div>
						<div className="ph-kpi">
							<span>SGST</span>
							<strong>₹{report.gstSummary.sgstTotal.toFixed(2)}</strong>
						</div>
						<div className="ph-kpi">
							<span>IGST</span>
							<strong>₹{report.gstSummary.igstTotal.toFixed(2)}</strong>
						</div>
						<div className="ph-kpi">
							<span>{t("gst.totalTax")}</span>
							<strong>₹{report.gstSummary.totalTax.toFixed(2)}</strong>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
