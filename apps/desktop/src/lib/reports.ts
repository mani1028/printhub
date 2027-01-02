import type { GstInvoiceRecord } from "./gst";

export type ReportRange = "today" | "week" | "month" | "custom";

export interface ReportJobLike {
	id: string;
	createdAt: number;
	status: string;
	amount?: number;
	paid?: boolean;
	paymentMethod?: string;
	title?: string;
	kind?: string;
	requestedServices?: string[];
	billItems?: { name: string; qty?: number; price?: number; total?: number }[];
	gstInvoice?: GstInvoiceRecord;
}

export interface ServiceBreakdownRow {
	name: string;
	count: number;
	revenue: number;
}

export interface HourBucket {
	hour: number;
	label: string;
	count: number;
	revenue: number;
}

export interface GstSummary {
	invoiceCount: number;
	taxableTotal: number;
	cgstTotal: number;
	sgstTotal: number;
	igstTotal: number;
	totalTax: number;
	grandTotal: number;
}

export interface OwnerReport {
	range: ReportRange;
	startMs: number;
	endMs: number;
	totalJobs: number;
	completedJobs: number;
	totalRevenue: number;
	paidRevenue: number;
	unpaidRevenue: number;
	paymentSplit: {
		cash: number;
		upi: number;
		khata: number;
		other: number;
	};
	byService: ServiceBreakdownRow[];
	topServices: ServiceBreakdownRow[];
	busiestHours: HourBucket[];
	gstSummary: GstSummary;
}

function round2(n: number): number {
	return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function rangeBounds(
	range: ReportRange,
	now: Date = new Date(),
	customStart?: string,
	customEnd?: string,
): { startMs: number; endMs: number } {
	const end = new Date(now);
	end.setHours(23, 59, 59, 999);
	const start = new Date(now);
	start.setHours(0, 0, 0, 0);

	if (range === "today") {
		return { startMs: start.getTime(), endMs: end.getTime() };
	}
	if (range === "week") {
		const day = start.getDay(); // 0=Sun
		const diff = day === 0 ? 6 : day - 1; // Monday start
		start.setDate(start.getDate() - diff);
		return { startMs: start.getTime(), endMs: end.getTime() };
	}
	if (range === "month") {
		start.setDate(1);
		return { startMs: start.getTime(), endMs: end.getTime() };
	}
	// custom
	const s = customStart ? new Date(customStart + "T00:00:00") : start;
	const e = customEnd ? new Date(customEnd + "T23:59:59.999") : end;
	return {
		startMs: Number.isNaN(s.getTime()) ? start.getTime() : s.getTime(),
		endMs: Number.isNaN(e.getTime()) ? end.getTime() : e.getTime(),
	};
}

function hourLabel(h: number): string {
	if (h === 0) return "12a";
	if (h < 12) return `${h}a`;
	if (h === 12) return "12p";
	return `${h - 12}p`;
}

export function computeOwnerReport(
	jobs: ReportJobLike[],
	range: ReportRange,
	opts?: { now?: Date; customStart?: string; customEnd?: string },
): OwnerReport {
	const { startMs, endMs } = rangeBounds(range, opts?.now, opts?.customStart, opts?.customEnd);
	const filtered = jobs.filter(
		(j) =>
			j.status !== "Rejected" &&
			j.status !== "cancelled" &&
			j.createdAt >= startMs &&
			j.createdAt <= endMs,
	);

	let totalRevenue = 0;
	let paidRevenue = 0;
	let unpaidRevenue = 0;
	let completedJobs = 0;
	const paymentSplit = { cash: 0, upi: 0, khata: 0, other: 0 };
	const serviceMap = new Map<string, { count: number; revenue: number }>();
	const hours: HourBucket[] = Array.from({ length: 24 }, (_, hour) => ({
		hour,
		label: hourLabel(hour),
		count: 0,
		revenue: 0,
	}));
	const gstSummary: GstSummary = {
		invoiceCount: 0,
		taxableTotal: 0,
		cgstTotal: 0,
		sgstTotal: 0,
		igstTotal: 0,
		totalTax: 0,
		grandTotal: 0,
	};

	const addSvc = (name: string, count: number, rev: number) => {
		const key = name.trim() || "Print Job";
		const cur = serviceMap.get(key) ?? { count: 0, revenue: 0 };
		cur.count += count;
		cur.revenue = round2(cur.revenue + rev);
		serviceMap.set(key, cur);
	};

	for (const j of filtered) {
		const amt = Math.max(0, Number(j.amount) || 0);
		totalRevenue = round2(totalRevenue + amt);
		if (j.status === "Completed" || j.status === "collected" || j.status === "done" || j.status === "printed") {
			completedJobs += 1;
		}
		const pm = (j.paymentMethod || "").toLowerCase();
		if (pm === "khata") {
			paymentSplit.khata = round2(paymentSplit.khata + amt);
			if (j.paid) paidRevenue = round2(paidRevenue + amt);
			else unpaidRevenue = round2(unpaidRevenue + amt);
		} else if (j.paid) {
			paidRevenue = round2(paidRevenue + amt);
			if (pm === "upi") paymentSplit.upi = round2(paymentSplit.upi + amt);
			else if (pm === "cash") paymentSplit.cash = round2(paymentSplit.cash + amt);
			else paymentSplit.other = round2(paymentSplit.other + amt);
		} else {
			unpaidRevenue = round2(unpaidRevenue + amt);
		}

		const hr = new Date(j.createdAt).getHours();
		if (hours[hr]) {
			hours[hr].count += 1;
			hours[hr].revenue = round2(hours[hr].revenue + amt);
		}

		if (Array.isArray(j.billItems) && j.billItems.length > 0) {
			for (const bi of j.billItems) {
				const lineRev = Number(bi.total ?? (Number(bi.qty || 1) * Number(bi.price || 0))) || 0;
				addSvc(bi.name || "Service", Number(bi.qty) || 1, lineRev);
			}
		} else if (Array.isArray(j.requestedServices) && j.requestedServices.length > 0) {
			const share = amt / j.requestedServices.length;
			for (const sv of j.requestedServices) {
				addSvc(sv, 1, share);
			}
		} else {
			addSvc(j.kind === "walkin" ? "Walk-in Service" : "Document Print", 1, amt);
		}

		if (j.gstInvoice) {
			gstSummary.invoiceCount += 1;
			gstSummary.taxableTotal = round2(gstSummary.taxableTotal + j.gstInvoice.taxableTotal);
			gstSummary.cgstTotal = round2(gstSummary.cgstTotal + j.gstInvoice.cgstTotal);
			gstSummary.sgstTotal = round2(gstSummary.sgstTotal + j.gstInvoice.sgstTotal);
			gstSummary.igstTotal = round2(gstSummary.igstTotal + j.gstInvoice.igstTotal);
			gstSummary.totalTax = round2(gstSummary.totalTax + j.gstInvoice.totalTax);
			gstSummary.grandTotal = round2(gstSummary.grandTotal + j.gstInvoice.grandTotal);
		}
	}

	const byService = Array.from(serviceMap.entries())
		.map(([name, v]) => ({ name, count: v.count, revenue: v.revenue }))
		.sort((a, b) => b.revenue - a.revenue || b.count - a.count);

	return {
		range,
		startMs,
		endMs,
		totalJobs: filtered.length,
		completedJobs,
		totalRevenue,
		paidRevenue,
		unpaidRevenue,
		paymentSplit,
		byService,
		topServices: byService.slice(0, 5),
		busiestHours: hours,
		gstSummary,
	};
}

function csvCell(v: string | number): string {
	const s = String(v);
	if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
	return s;
}

export function reportToCsv(report: OwnerReport): string {
	const lines: string[] = [];
	lines.push("Section,Metric,Count,Amount (INR)");
	lines.push(["Summary", "Total Jobs", report.totalJobs, report.totalRevenue.toFixed(2)].map(csvCell).join(","));
	lines.push(["Summary", "Paid Revenue", "", report.paidRevenue.toFixed(2)].map(csvCell).join(","));
	lines.push(["Summary", "Unpaid Revenue", "", report.unpaidRevenue.toFixed(2)].map(csvCell).join(","));
	lines.push(["Payments", "Cash", "", report.paymentSplit.cash.toFixed(2)].map(csvCell).join(","));
	lines.push(["Payments", "UPI", "", report.paymentSplit.upi.toFixed(2)].map(csvCell).join(","));
	lines.push(["Payments", "Khata", "", report.paymentSplit.khata.toFixed(2)].map(csvCell).join(","));
	for (const sv of report.byService) {
		lines.push(["Service", sv.name, sv.count, sv.revenue.toFixed(2)].map(csvCell).join(","));
	}
	if (report.gstSummary.invoiceCount > 0) {
		lines.push(["GST", "Taxable Value", report.gstSummary.invoiceCount, report.gstSummary.taxableTotal.toFixed(2)].map(csvCell).join(","));
		lines.push(["GST", "CGST", "", report.gstSummary.cgstTotal.toFixed(2)].map(csvCell).join(","));
		lines.push(["GST", "SGST", "", report.gstSummary.sgstTotal.toFixed(2)].map(csvCell).join(","));
		lines.push(["GST", "IGST", "", report.gstSummary.igstTotal.toFixed(2)].map(csvCell).join(","));
		lines.push(["GST", "Total Tax", "", report.gstSummary.totalTax.toFixed(2)].map(csvCell).join(","));
	}
	return lines.join("\n");
}

function esc(s: string): string {
	return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function renderOwnerReportA4Html(report: OwnerReport, shopName: string): string {
	const fmtDate = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
	const svcRows = report.byService
		.map((s) => `<tr><td>${esc(s.name)}</td><td class="r">${s.count}</td><td class="r">₹${s.revenue.toFixed(2)}</td></tr>`)
		.join("") || '<tr><td colspan="3">No jobs in this period</td></tr>';
	const gstBlock = report.gstSummary.invoiceCount > 0
		? `<h2>GST Summary (${report.gstSummary.invoiceCount} Tax Invoices)</h2>
		<table><thead><tr><th>Taxable Value</th><th class="r">CGST</th><th class="r">SGST</th><th class="r">IGST</th><th class="r">Total Tax</th><th class="r">Grand Total</th></tr></thead>
		<tbody><tr><td>₹${report.gstSummary.taxableTotal.toFixed(2)}</td><td class="r">₹${report.gstSummary.cgstTotal.toFixed(2)}</td><td class="r">₹${report.gstSummary.sgstTotal.toFixed(2)}</td><td class="r">₹${report.gstSummary.igstTotal.toFixed(2)}</td><td class="r">₹${report.gstSummary.totalTax.toFixed(2)}</td><td class="r"><strong>₹${report.gstSummary.grandTotal.toFixed(2)}</strong></td></tr></tbody></table>`
		: "";
	return `<!doctype html><html><head><meta charset="utf-8"><title>Owner Report — ${esc(shopName)}</title>
	<style>
		@page { size: A4; margin: 14mm; }
		body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; margin: 0; padding: 24px; font-size: 13px; }
		h1 { margin: 0 0 4px; font-size: 20px; } h2 { margin: 20px 0 8px; font-size: 15px; }
		.kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 16px 0; }
		.kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; background: #f8fafc; }
		.kpi span { display: block; font-size: 11px; color: #64748b; } .kpi strong { font-size: 17px; }
		table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; }
		th { background: #f1f5f9; } .r { text-align: right; }
	</style></head><body>
		<h1>${esc(shopName || "PrintHub Shop")} — Owner Report</h1>
		<div style="color:#64748b">Period: ${esc(fmtDate(report.startMs))} to ${esc(fmtDate(report.endMs))} · Generated locally by PrintHub</div>
		<div class="kpis">
			<div class="kpi"><span>Total Revenue</span><strong>₹${report.totalRevenue.toFixed(2)}</strong></div>
			<div class="kpi"><span>Jobs</span><strong>${report.totalJobs}</strong></div>
			<div class="kpi"><span>Cash / UPI</span><strong>₹${report.paymentSplit.cash.toFixed(0)} / ₹${report.paymentSplit.upi.toFixed(0)}</strong></div>
			<div class="kpi"><span>Khata</span><strong>₹${report.paymentSplit.khata.toFixed(2)}</strong></div>
		</div>
		<h2>Earnings by Service</h2>
		<table><thead><tr><th>Service</th><th class="r">Qty / Jobs</th><th class="r">Revenue</th></tr></thead><tbody>${svcRows}</tbody></table>
		${gstBlock}
	</body></html>`;
}
