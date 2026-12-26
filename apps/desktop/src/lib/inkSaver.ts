/**
 * Optional Smart Ink Saver (v1, frontend).
 *
 * Honest scope: this is a pixel-classification optimizer on rendered pages,
 * NOT element/vector analysis and NOT a measured ink saving. Dark pixels
 * (text, QR codes, barcodes, signatures, stamps) are preserved exactly;
 * light/coloured backgrounds and fills are lightened toward white; mid-tone
 * (photo-like) pixels get reduced density. It never applies a blind
 * whole-page opacity fade. Optimized output is a rasterised PDF (page images
 * embedded via pdf-lib) — Standard/Protected modes keep the original vector
 * PDF completely untouched. See docs/INK_SAVER.md.
 *
 * Ink index (illustrative only): per pixel, ink = ((255-r)+(255-g)+(255-b)) /
 * (3*255), averaged over all pixels. The original page is normalised to 100;
 * the optimized index is 100 * after/before. Actual ink/toner use depends on
 * printer, driver, paper and document — verify with a physical test print
 * before trusting any number. No savings are guaranteed or advertised.
 */
import { PDFDocument } from "pdf-lib";
import { getDocument } from "./pdfRenderer";
import { dataUrlToBytes } from "./pdfTools";

import type { InkMode } from "./inkModes";
export { INK_MODES, type InkMode } from "./inkModes";

export type InkStats = {
	/** Normalised illustrative index of the original (always 100). */
	beforeIndex: number;
	/** Illustrative index after optimization, relative to original = 100. */
	afterIndex: number;
	/** Theoretical reduction %, illustrative only. */
	reductionPct: number;
	pages: number;
};

export type InkPreview = {
	originalUrl: string;
	optimizedUrl: string;
	stats: InkStats;
};

const MAX_PAGES = 50;
const MAX_DIM = 2480; // ~A4 at 300dpi long edge cap for safety

function strengthFor(mode: InkMode, customStrength: number): number {
	switch (mode) {
		case "smart":
			return 0.65;
		case "economy":
			return 0.9;
		case "custom":
			return Math.min(1, Math.max(0, customStrength / 100));
		default:
			return 0;
	}
}

/**
 * Optimize one rendered page in place. Returns ink sums before/after.
 * Classification (luminance Y, saturation S):
 *  - Y < 90            -> preserved exactly (black text, QR, barcode, signature, stamp, small text)
 *  - Y > 245           -> white, unchanged
 *  - textonly, Y >= 140 -> whitened (decorative/background removed; dark text kept)
 *  - light background (Y > 180)      -> lightened toward white by strength
 *  - saturated fill (S > 0.35)       -> desaturated + lightened by strength*0.85
 *  - mid-tone / photo-like           -> density reduced by strength*0.4 (smart)
 *                                       or strength*0.6 (economy/custom high);
 *                                       optional grayscale first
 * Anti-aliased text edges (90 <= Y <= 140, low saturation) are preserved so
 * small text does not fade.
 */
export function optimizeImageData(
	img: ImageData,
	mode: InkMode,
	customStrength = 50,
	grayscalePhotos = false,
): { before: number; after: number } {
	const d = img.data;
	const f = strengthFor(mode, customStrength);
	let before = 0;
	let after = 0;
	for (let i = 0; i < d.length; i += 4) {
		let r = d[i],
			g = d[i + 1],
			b = d[i + 2];
		before += (765 - r - g - b) / 765;
		if (
			mode === "textonly" ||
			((mode === "smart" || mode === "economy" || mode === "custom") && f > 0)
		) {
			const max = Math.max(r, g, b);
			const min = Math.min(r, g, b);
			const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
			const sat = max === 0 ? 0 : (max - min) / max;
			const lighten = (k: number) => {
				r += (255 - r) * k;
				g += (255 - g) * k;
				b += (255 - b) * k;
			};
			if (y < 90 || y > 245) {
				// preserved exactly
			} else if (mode === "textonly") {
				if (y >= 140) {
					r = 255;
					g = 255;
					b = 255;
				}
				// 90..140: anti-aliased text edges / grey text — preserved
			} else if (y <= 140 && sat < 0.25) {
				// grey text / edges — preserved to protect readability
			} else if (y > 180) {
				lighten(f); // coloured/light backgrounds, table shading
			} else if (sat > 0.35) {
				const grey = y;
				const desat = f * 0.6;
				r += (grey - r) * desat;
				g += (grey - g) * desat;
				b += (grey - b) * desat;
				lighten(f * 0.7);
			} else {
				// mid-tone / photo-like
				if (grayscalePhotos || mode === "economy") {
					r = y;
					g = y;
					b = y;
				}
				lighten(f * (mode === "economy" ? 0.55 : 0.35));
			}
			d[i] = r;
			d[i + 1] = g;
			d[i + 2] = b;
		}
		after += (765 - d[i] - d[i + 1] - d[i + 2]) / 765;
	}
	return { before, after };
}

function stats(before: number, after: number, pages: number): InkStats {
	const ratio = before > 0 ? after / before : 1;
	return {
		beforeIndex: 100,
		afterIndex: Math.round(ratio * 100),
		reductionPct: Math.max(0, Math.round((1 - ratio) * 100)),
		pages,
	};
}

async function loadPdf(dataUrl: string) {
	const task = getDocument({ data: dataUrlToBytes(dataUrl) });
	const doc = await task.promise;
	return { doc, destroy: () => task.destroy() };
}

async function renderPage(
	doc: Awaited<ReturnType<typeof loadPdf>>["doc"],
	pageNum: number,
	targetWidth: number,
): Promise<{ canvas: HTMLCanvasElement; widthPt: number; heightPt: number }> {
	const page = await doc.getPage(pageNum);
	const base = page.getViewport({ scale: 1 });
	let scale = targetWidth / base.width;
	scale = Math.min(scale, MAX_DIM / Math.max(base.width, base.height));
	const viewport = page.getViewport({ scale });
	const canvas = document.createElement("canvas");
	canvas.width = Math.ceil(viewport.width);
	canvas.height = Math.ceil(viewport.height);
	const ctx = canvas.getContext("2d")!;
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	await page.render({ canvas, canvasContext: ctx, viewport }).promise;
	return { canvas, widthPt: base.width, heightPt: base.height };
}

/** Render page 1 original vs optimized for side-by-side preview. */
export async function previewInkSaver(
	dataUrl: string,
	mode: InkMode,
	customStrength = 50,
	grayscalePhotos = false,
): Promise<InkPreview> {
	const { doc, destroy } = await loadPdf(dataUrl);
	try {
		const { canvas } = await renderPage(doc, 1, 900);
		const originalUrl = canvas.toDataURL("image/png");
		const ctx = canvas.getContext("2d")!;
		const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
		const { before, after } = optimizeImageData(
			img,
			mode,
			customStrength,
			grayscalePhotos,
		);
		ctx.putImageData(img, 0, 0);
		return {
			originalUrl,
			optimizedUrl: canvas.toDataURL("image/png"),
			stats: stats(before, after, doc.numPages),
		};
	} finally {
		await destroy();
	}
}

/**
 * Produce an optimized (rasterised) PDF for all pages (capped at MAX_PAGES).
 * Only call for smart/economy/textonly/custom — Standard/Protected must keep
 * the original file untouched.
 */
export async function applyInkSaver(
	dataUrl: string,
	mode: InkMode,
	customStrength = 50,
	grayscalePhotos = false,
): Promise<{ bytes: Uint8Array; stats: InkStats }> {
	if (mode === "standard" || mode === "protected") {
		throw new Error(
			"Standard/Protected mode keeps the original document unchanged — no optimized copy is created.",
		);
	}
	const { doc, destroy } = await loadPdf(dataUrl);
	try {
		const pages = Math.min(doc.numPages, MAX_PAGES);
		if (doc.numPages > MAX_PAGES) {
			throw new Error(
				`Document has ${doc.numPages} pages; ink saver is capped at ${MAX_PAGES} pages for safety. Split the PDF first.`,
			);
		}
		const out = await PDFDocument.create();
		let before = 0;
		let after = 0;
		for (let p = 1; p <= pages; p++) {
			const { canvas, widthPt, heightPt } = await renderPage(doc, p, 1654); // ~200dpi A4
			const ctx = canvas.getContext("2d")!;
			const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
			const s = optimizeImageData(img, mode, customStrength, grayscalePhotos);
			before += s.before;
			after += s.after;
			ctx.putImageData(img, 0, 0);
			const jpg = dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.85));
			const embedded = await out.embedJpg(jpg);
			const page = out.addPage([widthPt, heightPt]);
			page.drawImage(embedded, {
				x: 0,
				y: 0,
				width: widthPt,
				height: heightPt,
			});
		}
		return { bytes: await out.save(), stats: stats(before, after, pages) };
	} finally {
		await destroy();
	}
}

/** Mean ink density of a canvas (0..1), same formula as the optimizer's index. */
function inkDensity(canvas: HTMLCanvasElement): number {
	const ctx = canvas.getContext("2d")!;
	const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
	let sum = 0;
	for (let i = 0; i < data.length; i += 4) {
		sum += (765 - data[i] - data[i + 1] - data[i + 2]) / 765;
	}
	return sum / Math.max(1, data.length / 4);
}

async function renderFirst(dataUrl: string): Promise<{ url: string; density: number }> {
	const { doc, destroy } = await loadPdf(dataUrl);
	try {
		const { canvas } = await renderPage(doc, 1, 900);
		return { url: canvas.toDataURL("image/png"), density: inkDensity(canvas) };
	} finally {
		await destroy();
	}
}

/**
 * Side-by-side of an already-saved ink-saver copy against its original (page 1).
 * The original may be missing (deleted from Files): then only the copy is rendered.
 */
export async function compareInkPdfs(
	originalDataUrl: string | null,
	copyDataUrl: string,
): Promise<{ originalUrl: string | null; optimizedUrl: string; stats: InkStats | null }> {
	const copy = await renderFirst(copyDataUrl);
	if (!originalDataUrl) return { originalUrl: null, optimizedUrl: copy.url, stats: null };
	const orig = await renderFirst(originalDataUrl);
	const afterIndex = orig.density > 0 ? Math.round((copy.density / orig.density) * 100) : 100;
	return {
		originalUrl: orig.url,
		optimizedUrl: copy.url,
		stats: {
			beforeIndex: 100,
			afterIndex,
			reductionPct: Math.max(0, 100 - afterIndex),
			pages: 1,
		},
	};
}
