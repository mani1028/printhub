import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import type { PrintOptions, TwoUpLayout } from "./types";
import { parseRange } from "./types";

export const dataUrlToBytes = (dataUrl: string): Uint8Array => {
	const b64 = dataUrl.split(",")[1] ?? "";
	const bin = atob(b64);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
};
export const bytesToDataUrl = (
	bytes: Uint8Array,
	mime = "application/pdf",
): string => {
	let bin = "";
	const chunk = 0x8000;
	for (let i = 0; i < bytes.length; i += chunk)
		bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
	return `data:${mime};base64,${btoa(bin)}`;
};
export async function validateAndCountPdf(bytes: Uint8Array): Promise<number> {
	if (!bytes || bytes.length < 8) {
		throw new Error("This PDF file is empty or corrupted.");
	}
	const head = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 1024)));
	if (!head.includes("%PDF-")) {
		throw new Error("This file is not a valid PDF.");
	}
	try {
		const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
		const count = doc.getPageCount();
		if (count < 1) throw new Error("This PDF has no pages.");
		return count;
	} catch (e) {
		throw new Error(
			e instanceof Error && e.message.includes("no pages")
				? e.message
				: "This PDF is corrupted or unreadable and cannot be added.",
		);
	}
}

export async function validateImageBytes(bytes: Uint8Array, mime: string): Promise<void> {
	if (!bytes || bytes.length < 8) {
		throw new Error("This image file is empty or corrupted.");
	}
	if (typeof window === "undefined" || typeof Image === "undefined") return;
	const blob = new Blob([bytes as unknown as BlobPart], { type: mime || "image/png" });
	const url = URL.createObjectURL(blob);
	try {
		await new Promise<void>((resolve, reject) => {
			const img = new Image();
			img.onload = () => {
				if (img.naturalWidth > 0 && img.naturalHeight > 0) resolve();
				else reject(new Error("This image has invalid dimensions."));
			};
			img.onerror = () => reject(new Error("This image file is corrupted or unreadable."));
			img.src = url;
		});
	} finally {
		URL.revokeObjectURL(url);
	}
}

export async function pdfPageCount(dataUrl: string): Promise<number> {
	try {
		return (
			await PDFDocument.load(dataUrlToBytes(dataUrl), {
				ignoreEncryption: true,
			})
		).getPageCount();
	} catch {
		return 1;
	}
}
export async function inspectPdf(bytes: Uint8Array) {
	const pages = (await PDFDocument.load(bytes)).getPages();
	if (!pages.length) throw new Error("This PDF has no pages.");
	const sizes = new Set(
		pages.map((page) => {
			const { width, height } = page.getCropBox();
			const sideways = Math.abs(page.getRotation().angle % 180) === 90;
			const mm = (points: number) => Math.round((points * 25.4) / 72);
			return `${mm(sideways ? height : width)} × ${mm(sideways ? width : height)} mm`;
		}),
	);
	return {
		pages: pages.length,
		dimensions: sizes.size === 1 ? [...sizes][0] : "Mixed page sizes",
	};
}
export async function rotatePdf(
	dataUrl: string,
	range: string,
	angle = 90,
): Promise<Uint8Array> {
	const doc = await PDFDocument.load(dataUrlToBytes(dataUrl));
	for (const p of parseRange(range, doc.getPageCount())) {
		const page = doc.getPage(p - 1);
		page.setRotation(degrees((page.getRotation().angle + angle) % 360));
	}
	return doc.save();
}
export async function deletePages(
	dataUrl: string,
	range: string,
): Promise<Uint8Array> {
	const doc = await PDFDocument.load(dataUrlToBytes(dataUrl));
	const drop = new Set(parseRange(range, doc.getPageCount()));
	if (drop.size >= doc.getPageCount())
		throw new Error("Cannot delete every page.");
	[...drop].sort((a, b) => b - a).forEach((p) => {
		doc.removePage(p - 1);
	});
	return doc.save();
}
export async function extractPages(
	dataUrl: string,
	range: string,
): Promise<Uint8Array> {
	const src = await PDFDocument.load(dataUrlToBytes(dataUrl));
	const out = await PDFDocument.create();
	const pages = await out.copyPages(
		src,
		parseRange(range, src.getPageCount()).map((p) => p - 1),
	);
	pages.forEach((p) => {
		out.addPage(p);
	});
	return out.save();
}
export async function mergePdfs(dataUrls: string[]): Promise<Uint8Array> {
	if (dataUrls.length < 2)
		throw new Error("Select at least 2 PDF documents to merge.");
	const out = await PDFDocument.create();
	for (const u of dataUrls) {
		const src = await PDFDocument.load(dataUrlToBytes(u));
		(await out.copyPages(src, src.getPageIndices())).forEach((p) => {
			out.addPage(p);
		});
	}
	return out.save();
}
async function embedImage(doc: PDFDocument, dataUrl: string) {
	const bytes = dataUrlToBytes(dataUrl);
	return dataUrl.startsWith("data:image/png")
		? doc.embedPng(bytes)
		: doc.embedJpg(bytes);
}
export async function imageToPdf(dataUrl: string): Promise<Uint8Array> {
	const doc = await PDFDocument.create();
	const img = await embedImage(doc, dataUrl);
	const page = doc.addPage([595, 842]); // A4
	const scale = Math.min(555 / img.width, 802 / img.height, 1);
	page.drawImage(img, {
		x: (595 - img.width * scale) / 2,
		y: (842 - img.height * scale) / 2,
		width: img.width * scale,
		height: img.height * scale,
	});
	return doc.save();
}
/** Basic passport layout: 8 copies (35x45mm) on one A4 sheet. */
export async function passportSheet(dataUrl: string): Promise<Uint8Array> {
	const doc = await PDFDocument.create();
	const img = await embedImage(doc, dataUrl);
	const page = doc.addPage([595, 842]);
	const w = 99,
		h = 128; // ~35x45mm in points
	for (let r = 0; r < 4; r++)
		for (let c = 0; c < 4; c++)
			if (r * 4 + c < 8)
				page.drawImage(img, {
					x: 40 + c * (w + 18),
					y: 842 - 60 - (r + 1) * (h + 14),
					width: w,
					height: h,
				});
	return doc.save();
}
/** Basic ID layout: same image front/back side by side on A4 (replace back later). */
export async function idCardSheet(dataUrl: string): Promise<Uint8Array> {
	const doc = await PDFDocument.create();
	const img = await embedImage(doc, dataUrl);
	const page = doc.addPage([595, 842]);
	const w = 242,
		h = 153; // ~85x54mm
	page.drawImage(img, { x: 36, y: 620, width: w, height: h });
	page.drawImage(img, { x: 36 + w + 24, y: 620, width: w, height: h });
	return doc.save();
}
/** Basic compression: re-save with object streams. Large image PDFs need native tools. */
export async function compressPdf(dataUrl: string): Promise<Uint8Array> {
	const doc = await PDFDocument.load(dataUrlToBytes(dataUrl));
	return doc.save({ useObjectStreams: true });
}

export async function reversePageOrder(dataUrl: string): Promise<Uint8Array> {
	const src = await PDFDocument.load(dataUrlToBytes(dataUrl), {
		ignoreEncryption: true,
	});
	const out = await PDFDocument.create();
	const n = src.getPageCount();
	const indices = Array.from({ length: n }, (_, i) => n - 1 - i);
	(await out.copyPages(src, indices)).forEach((p) => {
		out.addPage(p);
	});
	return out.save();
}

/** 1-based page order, e.g. "3,1,2". Must include every page exactly once. */
export async function reorderPages(
	dataUrl: string,
	order: string,
): Promise<Uint8Array> {
	const src = await PDFDocument.load(dataUrlToBytes(dataUrl), {
		ignoreEncryption: true,
	});
	const n = src.getPageCount();
	const parts = order.trim().split(/\s*,\s*|\s+/);
	const nums = parts.map(Number);
	if (
		nums.length !== n ||
		new Set(nums).size !== n ||
		parts.some((x, i) => !/^\d+$/.test(x) || nums[i] < 1 || nums[i] > n)
	) {
		throw new Error(`List each of the ${n} page numbers exactly once.`);
	}
	const out = await PDFDocument.create();
	(
		await out.copyPages(
			src,
			nums.map((p) => p - 1),
		)
	).forEach((p) => {
		out.addPage(p);
	});
	return out.save();
}

export async function watermarkPdf(
	dataUrl: string,
	text: string,
	range: string,
): Promise<Uint8Array> {
	const label = text.trim() || "DRAFT";
	const doc = await PDFDocument.load(dataUrlToBytes(dataUrl), {
		ignoreEncryption: true,
	});
	const font = await doc.embedFont(StandardFonts.HelveticaBold);
	for (const p of parseRange(range, doc.getPageCount())) {
		const page = doc.getPage(p - 1);
		const { width, height } = page.getSize();
		page.drawText(label, {
			x: width * 0.15,
			y: height * 0.45,
			size: Math.min(52, width / 8),
			font,
			color: rgb(0.75, 0.75, 0.75),
			rotate: degrees(-35),
			opacity: 0.35,
		});
	}
	return doc.save();
}

function drawPageOnSheet(
	out: PDFDocument,
	src: PDFDocument,
	sheet: ReturnType<PDFDocument["addPage"]>,
	pageNum: number,
	x: number,
	y: number,
	slotW: number,
	slotH: number,
	sheetH: number,
) {
	return (async () => {
		const srcPage = src.getPage(pageNum - 1);
		if (!srcPage.node.Contents()) return;
		const crop = srcPage.getCropBox();
		const embedded = await out.embedPage(srcPage, {
			left: crop.x,
			bottom: crop.y,
			right: crop.x + crop.width,
			top: crop.y + crop.height,
		});
		// Embedded pages omit /Rotate, which is clockwise in the source PDF.
		const rotation = ((srcPage.getRotation().angle % 360) + 360) % 360;
		const sideways = rotation === 90 || rotation === 270;
		const { width, height } = embedded;
		const scale = Math.min(
			slotW / (sideways ? height : width),
			slotH / (sideways ? width : height),
		);
		const w = width * scale;
		const h = height * scale;
		sheet.drawPage(embedded, {
			x:
				x +
				(slotW - (sideways ? h : w)) / 2 +
				(rotation === 180 ? w : rotation === 270 ? h : 0),
			y:
				sheetH -
				y -
				slotH +
				(slotH - (sideways ? w : h)) / 2 +
				(rotation === 90 ? w : rotation === 180 ? h : 0),
			width: w,
			height: h,
			rotate: degrees(-rotation),
		});
	})();
}

export async function twoUpPdf(
	dataUrl: string,
	range: string,
	layout: TwoUpLayout = "side-by-side",
): Promise<Uint8Array> {
	const src = await PDFDocument.load(dataUrlToBytes(dataUrl), {
		ignoreEncryption: true,
	});
	const nums = parseRange(range, src.getPageCount());
	const out = await PDFDocument.create();
	const stacked = layout === "stacked";
	const sheetW = stacked ? 595 : 842;
	const sheetH = stacked ? 842 : 595;
	const pad = 14;
	const slotW = stacked ? sheetW - pad * 2 : (sheetW - pad * 3) / 2;
	const slotH = stacked ? (sheetH - pad * 3) / 2 : sheetH - pad * 2;
	for (let i = 0; i < nums.length; i += 2) {
		const sheet = out.addPage([sheetW, sheetH]);
		for (let slot = 0; slot < 2; slot++) {
			const pageNum = nums[i + slot];
			if (!pageNum) break;
			const x = pad + (stacked ? 0 : slot * (slotW + pad));
			const y = pad + (stacked ? slot * (slotH + pad) : 0);
			await drawPageOnSheet(
				out,
				src,
				sheet,
				pageNum,
				x,
				y,
				slotW,
				slotH,
				sheetH,
			);
		}
	}
	return out.save();
}

export async function fourUpPdf(
	dataUrl: string,
	range: string,
): Promise<Uint8Array> {
	const src = await PDFDocument.load(dataUrlToBytes(dataUrl), {
		ignoreEncryption: true,
	});
	const nums = parseRange(range, src.getPageCount());
	const out = await PDFDocument.create();
	const sheetW = 595;
	const sheetH = 842;
	const pad = 12;
	const cellW = (sheetW - pad * 3) / 2;
	const cellH = (sheetH - pad * 3) / 2;
	for (let i = 0; i < nums.length; i += 4) {
		const sheet = out.addPage([sheetW, sheetH]);
		for (let slot = 0; slot < 4; slot++) {
			const pageNum = nums[i + slot];
			if (!pageNum) break;
			const col = slot % 2;
			const row = Math.floor(slot / 2);
			await drawPageOnSheet(
				out,
				src,
				sheet,
				pageNum,
				pad + col * (cellW + pad),
				pad + row * (cellH + pad),
				cellW,
				cellH,
				sheetH,
			);
		}
	}
	return out.save();
}

/** Apply N-up layout for printing (1 leaves file unchanged). */
export async function imposeForPrint(
	dataUrl: string,
	range: string,
	pagesPerSheet: 1 | 2 | 4,
	twoUpLayout?: TwoUpLayout,
): Promise<Uint8Array> {
	if (pagesPerSheet === 4) return fourUpPdf(dataUrl, range);
	if (pagesPerSheet === 2) return twoUpPdf(dataUrl, range, twoUpLayout);
	return dataUrlToBytes(dataUrl);
}

/** Customer page range + N-up applied — only these pages are sent to the printer. */
export async function preparePrintPdf(
	dataUrl: string,
	opts: PrintOptions,
): Promise<Uint8Array> {
	if (/^data:image\/(?:jpeg|png);base64,/i.test(dataUrl))
		dataUrl = bytesToDataUrl(await imageToPdf(dataUrl));
	if (opts.pagesPerSheet > 1)
		return imposeForPrint(
			dataUrl,
			opts.pageRange,
			opts.pagesPerSheet,
			opts.twoUpLayout,
		);
	if (opts.pageRange.trim()) return extractPages(dataUrl, opts.pageRange);
	return dataUrlToBytes(dataUrl);
}

export function download(dataUrl: string, name: string) {
	const a = document.createElement("a");
	a.href = dataUrl;
	a.download = name;
	a.click();
}

/** Crop every page by a percentage margin on all sides (original unchanged). */
export async function cropPdf(dataUrl: string, marginPct: number): Promise<Uint8Array> {
	if (!(marginPct > 0 && marginPct < 45)) throw new Error("Crop margin must be between 1% and 44%.");
	const doc = await PDFDocument.load(dataUrlToBytes(dataUrl));
	for (const page of doc.getPages()) {
		const { width, height } = page.getSize();
		const mx = (width * marginPct) / 100, my = (height * marginPct) / 100;
		page.setCropBox(mx, my, width - 2 * mx, height - 2 * my);
	}
	return doc.save();
}
export async function addPageNumbers(dataUrl: string, startAt = 1): Promise<Uint8Array> {
	const doc = await PDFDocument.load(dataUrlToBytes(dataUrl));
	const font = await doc.embedFont(StandardFonts.Helvetica);
	doc.getPages().forEach((page, i) => {
		const { width } = page.getSize(); const label = String(startAt + i);
		page.drawText(label, { x: width / 2 - font.widthOfTextAtSize(label, 10) / 2, y: 24, size: 10, font, color: rgb(0.25, 0.3, 0.38) });
	});
	return doc.save();
}
/** Text stamp at top/bottom of every page (shop name, COPY, date). */
export async function addTextStamp(dataUrl: string, text: string, where: "top" | "bottom"): Promise<Uint8Array> {
	const t = text.trim(); if (!t) throw new Error("Enter stamp text.");
	const doc = await PDFDocument.load(dataUrlToBytes(dataUrl));
	const font = await doc.embedFont(StandardFonts.HelveticaBold);
	for (const page of doc.getPages()) {
		const { width, height } = page.getSize();
		page.drawText(t, { x: Math.max(24, width - font.widthOfTextAtSize(t, 11) - 36), y: where === "top" ? height - 32 : 28, size: 11, font, color: rgb(0.07, 0.24, 0.45), opacity: 0.9 });
	}
	return doc.save();
}
