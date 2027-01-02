export interface GstServiceRate {
	serviceId: string;
	sacHsn: string;
	/** GST rate percentage entered by shop owner (e.g. 0, 5, 12, 18). Never hardcoded; defaults to 0/blank. */
	rate: number;
}

export interface GstSettings {
	enabled: boolean;
	gstin: string;
	legalName: string;
	stateCode: string;
	stateName: string;
	invoicePrefix: string;
	/** Per-service SAC/HSN and GST rate entered by the owner. */
	serviceRates: Record<string, { sacHsn: string; rate: number }>;
	/** Sequential counter per financial year (e.g. { "2026-27": 14 }) to guarantee no gaps. */
	fyCounters: Record<string, number>;
}

export interface GstLineItemInput {
	description: string;
	sacHsn?: string;
	quantity: number;
	unitPrice: number;
	gstRate: number;
}

export interface GstLineItemComputed extends GstLineItemInput {
	taxableValue: number;
	cgstRate: number;
	sgstRate: number;
	igstRate: number;
	cgstAmount: number;
	sgstAmount: number;
	igstAmount: number;
	lineTotal: number;
}

export interface GstInvoiceRecord {
	invoiceNumber: string;
	financialYear: string;
	issuedAt: number;
	invoiceType: "B2B" | "B2C";
	supplyType: "intra" | "inter";
	sellerLegalName: string;
	sellerGstin: string;
	sellerStateCode: string;
	sellerStateName: string;
	sellerAddress?: string;
	customerName: string;
	customerGstin?: string;
	customerStateCode?: string;
	customerStateName?: string;
	items: GstLineItemComputed[];
	taxableTotal: number;
	cgstTotal: number;
	sgstTotal: number;
	igstTotal: number;
	totalTax: number;
	grandTotal: number;
	amountInWords: string;
}

export const DEFAULT_GST_SETTINGS: GstSettings = {
	enabled: false,
	gstin: "",
	legalName: "",
	stateCode: "",
	stateName: "",
	invoicePrefix: "INV",
	serviceRates: {},
	fyCounters: {},
};

export const INDIAN_STATE_CODES: Record<string, string> = {
	"01": "Jammu and Kashmir",
	"02": "Himachal Pradesh",
	"03": "Punjab",
	"04": "Chandigarh",
	"05": "Uttarakhand",
	"06": "Haryana",
	"07": "Delhi",
	"08": "Rajasthan",
	"09": "Uttar Pradesh",
	"10": "Bihar",
	"11": "Sikkim",
	"12": "Arunachal Pradesh",
	"13": "Nagaland",
	"14": "Manipur",
	"15": "Mizoram",
	"16": "Tripura",
	"17": "Meghalaya",
	"18": "Assam",
	"19": "West Bengal",
	"20": "Jharkhand",
	"21": "Odisha",
	"22": "Chhattisgarh",
	"23": "Madhya Pradesh",
	"24": "Gujarat",
	"25": "Daman and Diu",
	"26": "Dadra and Nagar Haveli and Daman and Diu",
	"27": "Maharashtra",
	"28": "Andhra Pradesh (Old)",
	"29": "Karnataka",
	"30": "Goa",
	"31": "Lakshadweep",
	"32": "Kerala",
	"33": "Tamil Nadu",
	"34": "Puducherry",
	"35": "Andaman and Nicobar Islands",
	"36": "Telangana",
	"37": "Andhra Pradesh",
	"38": "Ladakh",
	"97": "Other Territory",
};

const GSTIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

/** Standard GSTIN Mod-36 checksum for the first 14 characters. */
export function computeGstChecksum(first14: string): string {
	const s = first14.trim().toUpperCase();
	if (s.length !== 14) return "";
	let sum = 0;
	for (let i = 0; i < 14; i++) {
		const codePoint = GSTIN_CHARS.indexOf(s[i]);
		if (codePoint < 0) return "";
		const factor = i % 2 === 0 ? 1 : 2;
		const product = codePoint * factor;
		const hash = Math.floor(product / 36) + (product % 36);
		sum += hash;
	}
	const remainder = sum % 36;
	const checkCode = (36 - remainder) % 36;
	return GSTIN_CHARS[checkCode] ?? "";
}

export interface GstinValidationResult {
	valid: boolean;
	normalized: string;
	stateCode: string;
	stateName: string;
	error?: string;
}

export function validateGstin(raw: string): GstinValidationResult {
	const normalized = (raw || "").trim().toUpperCase().replace(/\s+/g, "");
	if (!normalized) {
		return { valid: false, normalized: "", stateCode: "", stateName: "", error: "GSTIN is required" };
	}
	if (normalized.length !== 15) {
		return { valid: false, normalized, stateCode: "", stateName: "", error: "GSTIN must be 15 characters" };
	}
	if (!GSTIN_REGEX.test(normalized)) {
		return { valid: false, normalized, stateCode: "", stateName: "", error: "Invalid GSTIN format" };
	}
	const stateCode = normalized.slice(0, 2);
	const stateName = INDIAN_STATE_CODES[stateCode] || "";
	if (!stateName) {
		return { valid: false, normalized, stateCode, stateName: "", error: "Unknown GST state code" };
	}
	const expected = computeGstChecksum(normalized.slice(0, 14));
	if (expected !== normalized[14]) {
		return { valid: false, normalized, stateCode, stateName, error: "Invalid GSTIN checksum digit" };
	}
	return { valid: true, normalized, stateCode, stateName };
}

/** Financial year label (Apr-Mar), e.g. 2026-27 for Jan 2027, 2027-28 for Apr 2027. */
export function financialYearLabel(date: Date = new Date()): string {
	const year = date.getFullYear();
	const month = date.getMonth(); // 0 = Jan, 3 = Apr
	const startYear = month >= 3 ? year : year - 1;
	const endShort = String((startYear + 1) % 100).padStart(2, "0");
	return `${startYear}-${endShort}`;
}

/** Allocate the next sequential invoice number for the given FY with zero gaps. */
export function allocateGstInvoiceNumber(
	fyCounters: Record<string, number> | undefined,
	prefix: string,
	date: Date = new Date(),
): { invoiceNumber: string; financialYear: string; nextCounters: Record<string, number>; seq: number } {
	const fy = financialYearLabel(date);
	const cleanPrefix = (prefix || "INV").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 12) || "INV";
	const current = Math.max(0, Math.floor(Number(fyCounters?.[fy] ?? 0) || 0));
	const seq = current + 1;
	const nextCounters = { ...(fyCounters ?? {}), [fy]: seq };
	const invoiceNumber = `${cleanPrefix}/${fy}/${String(seq).padStart(4, "0")}`;
	return { invoiceNumber, financialYear: fy, nextCounters, seq };
}

function round2(n: number): number {
	return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calculateGstInvoice(opts: {
	invoiceNumber: string;
	financialYear: string;
	issuedAt?: number;
	sellerLegalName: string;
	sellerGstin: string;
	sellerAddress?: string;
	customerName: string;
	customerGstin?: string;
	items: GstLineItemInput[];
}): GstInvoiceRecord {
	const sellerCheck = validateGstin(opts.sellerGstin);
	const sellerStateCode = sellerCheck.stateCode || opts.sellerGstin.trim().slice(0, 2);
	const sellerStateName = sellerCheck.stateName || INDIAN_STATE_CODES[sellerStateCode] || "";

	const custRaw = (opts.customerGstin || "").trim().toUpperCase();
	const custCheck = custRaw ? validateGstin(custRaw) : null;
	const isB2B = Boolean(custCheck && custCheck.valid);
	const customerStateCode = isB2B && custCheck ? custCheck.stateCode : sellerStateCode;
	const customerStateName = isB2B && custCheck ? custCheck.stateName : sellerStateName;
	const supplyType: "intra" | "inter" =
		isB2B && customerStateCode && sellerStateCode && customerStateCode !== sellerStateCode ? "inter" : "intra";

	let taxableTotal = 0;
	let cgstTotal = 0;
	let sgstTotal = 0;
	let igstTotal = 0;

	const computedItems: GstLineItemComputed[] = opts.items.map((it) => {
		const qty = Math.max(0, Number(it.quantity) || 0);
		const unitPrice = Math.max(0, Number(it.unitPrice) || 0);
		const rate = Math.max(0, Math.min(100, Number(it.gstRate) || 0));
		const taxableValue = round2(qty * unitPrice);
		let cgstRate = 0;
		let sgstRate = 0;
		let igstRate = 0;
		let cgstAmount = 0;
		let sgstAmount = 0;
		let igstAmount = 0;
		if (supplyType === "inter") {
			igstRate = rate;
			igstAmount = round2((taxableValue * rate) / 100);
		} else {
			cgstRate = round2(rate / 2);
			sgstRate = round2(rate / 2);
			cgstAmount = round2((taxableValue * cgstRate) / 100);
			sgstAmount = round2((taxableValue * sgstRate) / 100);
		}
		const lineTotal = round2(taxableValue + cgstAmount + sgstAmount + igstAmount);
		taxableTotal = round2(taxableTotal + taxableValue);
		cgstTotal = round2(cgstTotal + cgstAmount);
		sgstTotal = round2(sgstTotal + sgstAmount);
		igstTotal = round2(igstTotal + igstAmount);
		return {
			...it,
			quantity: qty,
			unitPrice,
			gstRate: rate,
			taxableValue,
			cgstRate,
			sgstRate,
			igstRate,
			cgstAmount,
			sgstAmount,
			igstAmount,
			lineTotal,
		};
	});

	const totalTax = round2(cgstTotal + sgstTotal + igstTotal);
	const grandTotal = round2(taxableTotal + totalTax);

	return {
		invoiceNumber: opts.invoiceNumber,
		financialYear: opts.financialYear,
		issuedAt: opts.issuedAt ?? Date.now(),
		invoiceType: isB2B ? "B2B" : "B2C",
		supplyType,
		sellerLegalName: opts.sellerLegalName.trim(),
		sellerGstin: sellerCheck.normalized || opts.sellerGstin.trim().toUpperCase(),
		sellerStateCode,
		sellerStateName,
		sellerAddress: opts.sellerAddress?.trim() || "",
		customerName: opts.customerName.trim() || "Walk-in Customer",
		customerGstin: isB2B && custCheck ? custCheck.normalized : "",
		customerStateCode,
		customerStateName,
		items: computedItems,
		taxableTotal,
		cgstTotal,
		sgstTotal,
		igstTotal,
		totalTax,
		grandTotal,
		amountInWords: amountInWordsIndian(grandTotal),
	};
}

const ONES = [
	"", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
	"Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
	"Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigitWords(n: number): string {
	if (n === 0) return "";
	if (n < 20) return ONES[n];
	const t = Math.floor(n / 10);
	const o = n % 10;
	return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitWords(n: number): string {
	const h = Math.floor(n / 100);
	const rem = n % 100;
	const parts: string[] = [];
	if (h > 0) parts.push(`${ONES[h]} Hundred`);
	if (rem > 0) parts.push(twoDigitWords(rem));
	return parts.join(" ");
}

function intToIndianWords(n: number): string {
	if (n === 0) return "Zero";
	const parts: string[] = [];
	const crore = Math.floor(n / 10000000);
	const lakh = Math.floor((n % 10000000) / 100000);
	const thousand = Math.floor((n % 100000) / 1000);
	const hundred = n % 1000;
	if (crore > 0) parts.push(`${intToIndianWords(crore)} Crore`);
	if (lakh > 0) parts.push(`${twoDigitWords(lakh)} Lakh`);
	if (thousand > 0) parts.push(`${twoDigitWords(thousand)} Thousand`);
	if (hundred > 0) parts.push(threeDigitWords(hundred));
	return parts.join(" ");
}

/** Convert an INR amount into Indian numbering words (Crore / Lakh / Thousand / Rupees & Paise). */
export function amountInWordsIndian(amount: number): string {
	if (!Number.isFinite(amount) || amount <= 0) return "Rupees Zero Only";
	const rounded = round2(amount);
	const rupees = Math.floor(rounded);
	const paise = Math.round((rounded - rupees) * 100);
	const rupeePart = `Rupees ${intToIndianWords(rupees)}`;
	if (paise > 0) {
		return `${rupeePart} and ${twoDigitWords(paise)} Paise Only`;
	}
	return `${rupeePart} Only`;
}

function escHtml(s: string): string {
	return String(s || "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

function fmtInr(n: number): string {
	return "₹" + round2(n).toFixed(2);
}

/** Render a printable Tax Invoice HTML document in 80mm thermal or A4 format. */
export function renderGstInvoiceHtml(inv: GstInvoiceRecord, format: "80mm" | "a4"): string {
	const dateStr = new Date(inv.issuedAt).toLocaleDateString("en-IN", {
		day: "2-digit",
		month: "short",
		year: "numeric",
	});
	const isInter = inv.supplyType === "inter";
	if (format === "80mm") {
		const rows = inv.items
			.map(
				(it) => `<tr>
					<td style="padding:3px 0;vertical-align:top">
						<div style="font-weight:600">${escHtml(it.description)}</div>
						<div style="font-size:10px;color:#475569">${it.sacHsn ? "SAC/HSN: " + escHtml(it.sacHsn) + " · " : ""}${it.quantity} × ${fmtInr(it.unitPrice)} · GST ${it.gstRate}%</div>
					</td>
					<td style="padding:3px 0;text-align:right;white-space:nowrap;vertical-align:top">${fmtInr(it.lineTotal)}</td>
				</tr>`,
			)
			.join("");
		return `<!doctype html><html><head><meta charset="utf-8"><title>Tax Invoice ${escHtml(inv.invoiceNumber)}</title>
		<style>
			@page { size: 80mm auto; margin: 3mm; }
			body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; width: 74mm; margin: 0 auto; color: #0f172a; font-size: 11.5px; line-height: 1.38; }
			.c { text-align: center; } .b { font-weight: 700; } .hr { border-top: 1px dashed #64748b; margin: 6px 0; }
			table { width: 100%; border-collapse: collapse; }
			.tot td { padding: 2px 0; } .tot td:last-child { text-align: right; }
		</style></head><body>
			<div class="c b" style="font-size:13px">TAX INVOICE (${inv.invoiceType})</div>
			<div class="c b" style="font-size:14px;margin-top:2px">${escHtml(inv.sellerLegalName)}</div>
			${inv.sellerAddress ? `<div class="c" style="font-size:10.5px;color:#475569">${escHtml(inv.sellerAddress)}</div>` : ""}
			<div class="c" style="font-size:11px">GSTIN: ${escHtml(inv.sellerGstin)}</div>
			<div class="c" style="font-size:10.5px;color:#475569">State: ${escHtml(inv.sellerStateName)} (${escHtml(inv.sellerStateCode)})</div>
			<div class="hr"></div>
			<div><strong>Invoice:</strong> ${escHtml(inv.invoiceNumber)}</div>
			<div><strong>Date:</strong> ${escHtml(dateStr)}</div>
			<div><strong>Customer:</strong> ${escHtml(inv.customerName)}</div>
			${inv.customerGstin ? `<div><strong>Buyer GSTIN:</strong> ${escHtml(inv.customerGstin)}</div>` : ""}
			<div class="hr"></div>
			<table><tbody>${rows}</tbody></table>
			<div class="hr"></div>
			<table class="tot">
				<tr><td>Taxable Value</td><td>${fmtInr(inv.taxableTotal)}</td></tr>
				${isInter
					? `<tr><td>IGST</td><td>${fmtInr(inv.igstTotal)}</td></tr>`
					: `<tr><td>CGST</td><td>${fmtInr(inv.cgstTotal)}</td></tr><tr><td>SGST</td><td>${fmtInr(inv.sgstTotal)}</td></tr>`}
				<tr class="b" style="font-size:13px"><td>Grand Total</td><td>${fmtInr(inv.grandTotal)}</td></tr>
			</table>
			<div class="hr"></div>
			<div style="font-size:10.5px"><strong>In words:</strong> ${escHtml(inv.amountInWords)}</div>
			<div class="c" style="margin-top:8px;font-size:10px;color:#64748b">Computer-generated tax invoice · Powered by PrintHub</div>
		</body></html>`;
	}

	const rows = inv.items
		.map(
			(it, idx) => `<tr>
				<td>${idx + 1}</td>
				<td><strong>${escHtml(it.description)}</strong></td>
				<td>${escHtml(it.sacHsn || "–")}</td>
				<td class="r">${it.quantity}</td>
				<td class="r">${fmtInr(it.unitPrice)}</td>
				<td class="r">${fmtInr(it.taxableValue)}</td>
				${isInter
					? `<td class="r">${it.igstRate}%<br><small>${fmtInr(it.igstAmount)}</small></td>`
					: `<td class="r">${it.cgstRate}%<br><small>${fmtInr(it.cgstAmount)}</small></td><td class="r">${it.sgstRate}%<br><small>${fmtInr(it.sgstAmount)}</small></td>`}
				<td class="r"><strong>${fmtInr(it.lineTotal)}</strong></td>
			</tr>`,
		)
		.join("");

	return `<!doctype html><html><head><meta charset="utf-8"><title>Tax Invoice ${escHtml(inv.invoiceNumber)}</title>
	<style>
		@page { size: A4; margin: 14mm; }
		body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; margin: 0; padding: 24px; font-size: 13px; line-height: 1.45; }
		.wrap { max-width: 780px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 10px; padding: 24px; }
		.head { display: flex; justify-content: space-between; gap: 16px; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 16px; }
		.badge { display: inline-block; padding: 3px 9px; border-radius: 999px; background: #eff6ff; color: #1d4ed8; font-size: 11px; font-weight: 700; }
		.meta { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 18px; }
		.box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
		table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
		th, td { border: 1px solid #cbd5e1; padding: 7px 8px; text-align: left; font-size: 12.5px; }
		th { background: #f1f5f9; font-weight: 700; }
		.r { text-align: right; }
		.totals { width: 320px; margin-left: auto; }
		.totals td { border: none; border-bottom: 1px solid #e2e8f0; padding: 5px 4px; }
		.grand td { font-size: 15px; font-weight: 800; border-top: 2px solid #0f172a; border-bottom: none; padding-top: 8px; }
		.words { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; margin-top: 14px; font-size: 12.5px; }
		.foot { margin-top: 24px; display: flex; justify-content: space-between; color: #64748b; font-size: 11.5px; }
	</style></head><body><div class="wrap">
		<div class="head">
			<div>
				<span class="badge">TAX INVOICE · ${inv.invoiceType} · ${isInter ? "INTER-STATE (IGST)" : "INTRA-STATE (CGST + SGST)"}</span>
				<h1 style="margin:6px 0 2px;font-size:20px">${escHtml(inv.sellerLegalName)}</h1>
				${inv.sellerAddress ? `<div style="color:#475569">${escHtml(inv.sellerAddress)}</div>` : ""}
				<div><strong>GSTIN:</strong> ${escHtml(inv.sellerGstin)} · <strong>State:</strong> ${escHtml(inv.sellerStateName)} (${escHtml(inv.sellerStateCode)})</div>
			</div>
			<div style="text-align:right">
				<div style="font-size:16px;font-weight:800">${escHtml(inv.invoiceNumber)}</div>
				<div>Date: ${escHtml(dateStr)}</div>
				<div>FY: ${escHtml(inv.financialYear)}</div>
			</div>
		</div>
		<div class="meta">
			<div class="box">
				<div style="font-size:11px;text-transform:uppercase;color:#64748b;font-weight:700">Billed To</div>
				<div style="font-weight:700;font-size:14px;margin-top:3px">${escHtml(inv.customerName)}</div>
				${inv.customerGstin ? `<div>GSTIN: <strong>${escHtml(inv.customerGstin)}</strong></div>` : "<div>Unregistered / B2C Customer</div>"}
				<div>Place of Supply: ${escHtml(inv.customerStateName || inv.sellerStateName)} (${escHtml(inv.customerStateCode || inv.sellerStateCode)})</div>
			</div>
			<div class="box">
				<div style="font-size:11px;text-transform:uppercase;color:#64748b;font-weight:700">Supply Details</div>
				<div style="margin-top:3px">Supply Type: <strong>${isInter ? "Inter-State" : "Intra-State"}</strong></div>
				<div>Invoice Type: <strong>${inv.invoiceType}</strong></div>
				<div>Currency: INR (₹)</div>
			</div>
		</div>
		<table>
			<thead><tr>
				<th>#</th><th>Description</th><th>SAC/HSN</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Taxable</th>
				${isInter ? '<th class="r">IGST</th>' : '<th class="r">CGST</th><th class="r">SGST</th>'}
				<th class="r">Total</th>
			</tr></thead>
			<tbody>${rows}</tbody>
		</table>
		<table class="totals">
			<tr><td>Taxable Value</td><td class="r">${fmtInr(inv.taxableTotal)}</td></tr>
			${isInter
				? `<tr><td>IGST</td><td class="r">${fmtInr(inv.igstTotal)}</td></tr>`
				: `<tr><td>CGST</td><td class="r">${fmtInr(inv.cgstTotal)}</td></tr><tr><td>SGST</td><td class="r">${fmtInr(inv.sgstTotal)}</td></tr>`}
			<tr class="grand"><td>Grand Total</td><td class="r">${fmtInr(inv.grandTotal)}</td></tr>
		</table>
		<div class="words"><strong>Amount in words:</strong> ${escHtml(inv.amountInWords)}</div>
		<div class="foot">
			<span>This is a computer-generated Tax Invoice.</span>
			<span>For ${escHtml(inv.sellerLegalName)}</span>
		</div>
	</div></body></html>`;
}
