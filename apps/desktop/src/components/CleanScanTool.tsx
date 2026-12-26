import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PDFDocument } from "pdf-lib";
import {
	Download,
	ListPlus,
	Plus,
	Printer,
	RotateCw,
	ScanLine,
	Trash2,
	Upload,
} from "lucide-react";
import { bytesToDataUrl } from "../lib/pdfTools";
import { browserPrintPdf } from "./IdCardSheetTool";

/* ------------------------------------------------------------------ *
 * Photo-to-Clean-Scan Enhancer.
 * Removes shadows and grey paper cast from phone photos of documents
 * using local illumination normalization + contrast/white-point curves,
 * and exports a crisp multi-page A4 PDF (595.28 × 841.89 pt).
 * ------------------------------------------------------------------ */

const A4_W_PT = 595.28;
const A4_H_PT = 841.89;
const MM_TO_PT = 72 / 25.4;
const MARGIN_MM = 8;
const MAX_SOURCE_DIM = 2200;

export type ScanPreset = "bw" | "colour" | "original";

export type ScanEnhanceOpts = {
	preset: ScanPreset;
	/** 0..100 (default 75) */
	whiten: number;
	/** 0..100 (default 60) */
	contrast: number;
};

type ScanPage = {
	id: string;
	name: string;
	bitmap: HTMLCanvasElement;
	rotation: 0 | 90 | 180 | 270;
};

const loadImageEl = (url: string) =>
	new Promise<HTMLImageElement>((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error("Could not decode image."));
		img.src = url;
	});

async function loadPhotoCanvas(file: File): Promise<HTMLCanvasElement> {
	const name = file.name.toLowerCase();
	if (
		!file.type.startsWith("image/") &&
		!/\.(png|jpe?g|webp)$/i.test(name)
	) {
		throw new Error("Upload a JPG, PNG, or WebP document photo.");
	}
	const url = URL.createObjectURL(file);
	try {
		const img = await loadImageEl(url);
		const w = img.naturalWidth || img.width;
		const h = img.naturalHeight || img.height;
		if (!w || !h) throw new Error("Image is empty.");
		const scale = Math.min(1, MAX_SOURCE_DIM / Math.max(w, h));
		const cw = Math.max(1, Math.round(w * scale));
		const ch = Math.max(1, Math.round(h * scale));
		const c = document.createElement("canvas");
		c.width = cw;
		c.height = ch;
		const ctx = c.getContext("2d")!;
		ctx.fillStyle = "#ffffff";
		ctx.fillRect(0, 0, cw, ch);
		ctx.drawImage(img, 0, 0, cw, ch);
		return c;
	} finally {
		URL.revokeObjectURL(url);
	}
}

function rotateCanvas(
	src: HTMLCanvasElement,
	rotation: 0 | 90 | 180 | 270,
	maxDim?: number,
): HTMLCanvasElement {
	const swap = rotation === 90 || rotation === 270;
	const rawW = swap ? src.height : src.width;
	const rawH = swap ? src.width : src.height;
	const scale = maxDim ? Math.min(1, maxDim / Math.max(rawW, rawH)) : 1;
	const w = Math.max(1, Math.round(rawW * scale));
	const h = Math.max(1, Math.round(rawH * scale));
	const out = document.createElement("canvas");
	out.width = w;
	out.height = h;
	const ctx = out.getContext("2d")!;
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(0, 0, w, h);
	ctx.save();
	ctx.translate(w / 2, h / 2);
	ctx.rotate((rotation * Math.PI) / 180);
	if (swap) ctx.drawImage(src, -h / 2, -w / 2, h, w);
	else ctx.drawImage(src, -w / 2, -h / 2, w, h);
	ctx.restore();
	return out;
}

/**
 * Build a smooth local paper-illumination map from the source canvas.
 * Samples a coarse grid taking bright-biased (85th-percentile-like) paper
 * estimates so dark ink doesn't pull down the background, blurs it smoothly,
 * and upscales to full resolution.
 */
function buildIlluminationMap(
	src: HTMLCanvasElement,
): Uint8ClampedArray {
	const w = src.width;
	const h = src.height;
	const gridMax = 44;
	const scale = Math.min(1, gridMax / Math.max(w, h));
	const gw = Math.max(8, Math.round(w * scale));
	const gh = Math.max(8, Math.round(h * scale));

	// Step 1: downsample source to medium canvas (2x grid) so we can take
	// local max over each 2x2 block (morphological dilation removes thin ink).
	const mw = gw * 2;
	const mh = gh * 2;
	const med = document.createElement("canvas");
	med.width = mw;
	med.height = mh;
	const mctx = med.getContext("2d", { willReadFrequently: true })!;
	mctx.imageSmoothingEnabled = true;
	mctx.drawImage(src, 0, 0, mw, mh);
	const mdata = mctx.getImageData(0, 0, mw, mh).data;

	const gR = new Float32Array(gw * gh);
	const gG = new Float32Array(gw * gh);
	const gB = new Float32Array(gw * gh);

	for (let y = 0; y < gh; y++) {
		for (let x = 0; x < gw; x++) {
			let bestLum = -1;
			let br = 200;
			let bg = 200;
			let bb = 200;
			for (let dy = 0; dy < 2; dy++) {
				for (let dx = 0; dx < 2; dx++) {
					const idx = ((y * 2 + dy) * mw + (x * 2 + dx)) * 4;
					const r = mdata[idx];
					const g = mdata[idx + 1];
					const b = mdata[idx + 2];
					const lum = 0.299 * r + 0.587 * g + 0.114 * b;
					if (lum > bestLum) {
						bestLum = lum;
						br = r;
						bg = g;
						bb = b;
					}
				}
			}
			const gi = y * gw + x;
			gR[gi] = br;
			gG[gi] = bg;
			gB[gi] = bb;
		}
	}

	// Step 2: 3-pass separable 5-tap box blur on the coarse grid to get a
	// completely smooth illumination field (handles uneven phone shadows).
	const tmp = new Float32Array(gw * gh);
	const blurChannel = (ch: Float32Array) => {
		for (let pass = 0; pass < 3; pass++) {
			// Horizontal
			for (let y = 0; y < gh; y++) {
				const row = y * gw;
				for (let x = 0; x < gw; x++) {
					let sum = 0;
					let cnt = 0;
					for (let k = -2; k <= 2; k++) {
						const nx = x + k;
						if (nx >= 0 && nx < gw) {
							sum += ch[row + nx];
							cnt++;
						}
					}
					tmp[row + x] = sum / cnt;
				}
			}
			// Vertical
			for (let y = 0; y < gh; y++) {
				for (let x = 0; x < gw; x++) {
					let sum = 0;
					let cnt = 0;
					for (let k = -2; k <= 2; k++) {
						const ny = y + k;
						if (ny >= 0 && ny < gh) {
							sum += tmp[ny * gw + x];
							cnt++;
						}
					}
					ch[y * gw + x] = sum / cnt;
				}
			}
		}
	};
	blurChannel(gR);
	blurChannel(gG);
	blurChannel(gB);

	// Step 3: paint coarse grid back to a tiny canvas & upscale smoothly to w × h
	const small = document.createElement("canvas");
	small.width = gw;
	small.height = gh;
	const sctx = small.getContext("2d")!;
	const simg = sctx.createImageData(gw, gh);
	for (let i = 0; i < gw * gh; i++) {
		simg.data[i * 4] = Math.min(255, Math.max(24, Math.round(gR[i])));
		simg.data[i * 4 + 1] = Math.min(255, Math.max(24, Math.round(gG[i])));
		simg.data[i * 4 + 2] = Math.min(255, Math.max(24, Math.round(gB[i])));
		simg.data[i * 4 + 3] = 255;
	}
	sctx.putImageData(simg, 0, 0);

	const full = document.createElement("canvas");
	full.width = w;
	full.height = h;
	const fctx = full.getContext("2d", { willReadFrequently: true })!;
	fctx.imageSmoothingEnabled = true;
	fctx.imageSmoothingQuality = "high";
	fctx.drawImage(small, 0, 0, w, h);
	return fctx.getImageData(0, 0, w, h).data;
}

/**
 * Enhance a rotated document photo canvas into a clean white-paper scan.
 */
export function enhanceScanCanvas(
	upright: HTMLCanvasElement,
	opts: ScanEnhanceOpts,
): HTMLCanvasElement {
	const w = upright.width;
	const h = upright.height;
	const out = document.createElement("canvas");
	out.width = w;
	out.height = h;
	const ctx = out.getContext("2d", { willReadFrequently: true })!;
	ctx.drawImage(upright, 0, 0);

	if (opts.preset === "original") return out;

	const img = ctx.getImageData(0, 0, w, h);
	const data = img.data;
	const bg = buildIlluminationMap(upright);

	const whiten = Math.max(0, Math.min(1, opts.whiten / 100));
	const contrast = Math.max(0, Math.min(1, opts.contrast / 100));

	// White-point & black-point thresholds driven by the two sliders
	const whiteClip = 255 - whiten * 62; // at 75% -> ~208 maps to 255 white
	const blackClip = contrast * 58; // at 60% -> ~35 maps to 0 black
	const span = Math.max(16, whiteClip - blackClip);
	// Gamma curve: >1 deepens dark text while keeping near-white clean
	const gamma = 1 + contrast * 0.85;

	const mapTone = (v: number): number => {
		if (v >= whiteClip) return 255;
		if (v <= blackClip) return 0;
		const t = (v - blackClip) / span;
		return Math.round(Math.pow(t, gamma) * 255);
	};

	const isBw = opts.preset === "bw";

	for (let i = 0; i < data.length; i += 4) {
		const r = data[i];
		const g = data[i + 1];
		const b = data[i + 2];

		const bgR = Math.max(28, bg[i]);
		const bgG = Math.max(28, bg[i + 1]);
		const bgB = Math.max(28, bg[i + 2]);

		// Local illumination division removes shadows & grey/yellow paper cast
		const nr = Math.min(255, (r / bgR) * 255);
		const ng = Math.min(255, (g / bgG) * 255);
		const nb = Math.min(255, (b / bgB) * 255);

		// Blend with original if whiten is very low
		const blend = Math.min(1, whiten * 1.35 + 0.15);
		const cr = r + (nr - r) * blend;
		const cg = g + (ng - g) * blend;
		const cb = b + (nb - b) * blend;

		if (isBw) {
			const lum = 0.299 * cr + 0.587 * cg + 0.114 * cb;
			const v = mapTone(lum);
			data[i] = v;
			data[i + 1] = v;
			data[i + 2] = v;
		} else {
			// Clean Colour: whiten paper to pure white while keeping ink & stamps vivid
			const lum = 0.299 * cr + 0.587 * cg + 0.114 * cb;
			if (lum >= whiteClip) {
				// Pure paper background
				const chroma = Math.max(cr, cg, cb) - Math.min(cr, cg, cb);
				if (chroma < 26) {
					data[i] = 255;
					data[i + 1] = 255;
					data[i + 2] = 255;
				} else {
					data[i] = mapTone(cr);
					data[i + 1] = mapTone(cg);
					data[i + 2] = mapTone(cb);
				}
			} else {
				const mr = mapTone(cr);
				const mg = mapTone(cg);
				const mb = mapTone(cb);
				// Subtle saturation lift so blue/red stamps pop cleanly
				const mlum = 0.299 * mr + 0.587 * mg + 0.114 * mb;
				const sat = 1 + contrast * 0.22;
				data[i] = Math.min(255, Math.max(0, Math.round(mlum + (mr - mlum) * sat)));
				data[i + 1] = Math.min(255, Math.max(0, Math.round(mlum + (mg - mlum) * sat)));
				data[i + 2] = Math.min(255, Math.max(0, Math.round(mlum + (mb - mlum) * sat)));
			}
		}
		data[i + 3] = 255;
	}

	ctx.putImageData(img, 0, 0);
	return out;
}

function drawA4SheetPreview(
	canvas: HTMLCanvasElement,
	pageCanvas: HTMLCanvasElement | null,
	fitMargins: boolean,
	pageIndex: number,
	totalPages: number,
	compareMode: "cleaned" | "original",
) {
	const dpr = Math.min(window.devicePixelRatio || 1, 2);
	const cssW = 420;
	const cssH = Math.round((cssW * 297) / 210);
	canvas.width = Math.round(cssW * dpr);
	canvas.height = Math.round(cssH * dpr);
	const ctx = canvas.getContext("2d")!;
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

	// Crisp white A4 sheet
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(0, 0, cssW, cssH);

	if (!pageCanvas) {
		// Clean empty A4 guide
		const pad = 22;
		ctx.strokeStyle = "#cbd5e1";
		ctx.lineWidth = 1.25;
		ctx.setLineDash([6, 5]);
		ctx.strokeRect(pad, pad, cssW - pad * 2, cssH - pad * 2);
		ctx.setLineDash([]);
		ctx.fillStyle = "#64748b";
		ctx.font = "600 14px system-ui, -apple-system, sans-serif";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText("A4 Clean Scan Preview", cssW / 2, cssH / 2 - 12);
		ctx.fillStyle = "#94a3b8";
		ctx.font = "400 12px system-ui, -apple-system, sans-serif";
		ctx.fillText("Add document photos on the left", cssW / 2, cssH / 2 + 10);
		return;
	}

	const marginPx = fitMargins ? (MARGIN_MM / 210) * cssW : 0;
	const availW = cssW - marginPx * 2;
	const availH = cssH - marginPx * 2;
	const scale = Math.min(availW / pageCanvas.width, availH / pageCanvas.height);
	const dw = pageCanvas.width * scale;
	const dh = pageCanvas.height * scale;
	const dx = marginPx + (availW - dw) / 2;
	const dy = marginPx + (availH - dh) / 2;

	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = "high";
	ctx.drawImage(pageCanvas, dx, dy, dw, dh);

	if (fitMargins) {
		ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
		ctx.lineWidth = 1;
		ctx.strokeRect(dx, dy, dw, dh);
	}

	// Subtle status pill in bottom-right corner of preview only (not in exported PDF)
	const badge =
		compareMode === "original"
			? "Original photo"
			: totalPages > 1
				? `Cleaned · Page ${pageIndex + 1}/${totalPages}`
				: "Cleaned";
	ctx.font = "600 10.5px system-ui, -apple-system, sans-serif";
	const tw = ctx.measureText(badge).width;
	const bw = tw + 16;
	const bh = 20;
	const bx = cssW - bw - 10;
	const by = cssH - bh - 10;
	ctx.fillStyle =
		compareMode === "original"
			? "rgba(15, 23, 42, 0.72)"
			: "rgba(0, 111, 230, 0.86)";
	ctx.beginPath();
	ctx.roundRect(bx, by, bw, bh, 6);
	ctx.fill();
	ctx.fillStyle = "#ffffff";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillText(badge, bx + bw / 2, by + bh / 2 + 0.5);
}

async function canvasToJpegBytes(c: HTMLCanvasElement, quality = 0.92): Promise<Uint8Array> {
	const blob = await new Promise<Blob>((resolve, reject) =>
		c.toBlob(
			(b) => (b ? resolve(b) : reject(new Error("Could not encode scanned page."))),
			"image/jpeg",
			quality,
		),
	);
	return new Uint8Array(await blob.arrayBuffer());
}

export async function buildCleanScanPdf(
	pages: ScanPage[],
	opts: ScanEnhanceOpts,
	fitMargins: boolean,
): Promise<Uint8Array> {
	const pdf = await PDFDocument.create();
	const marginPt = fitMargins ? MARGIN_MM * MM_TO_PT : 0;
	const availW = A4_W_PT - marginPt * 2;
	const availH = A4_H_PT - marginPt * 2;

	for (const p of pages) {
		const upright = rotateCanvas(p.bitmap, p.rotation, MAX_SOURCE_DIM);
		const enhanced = enhanceScanCanvas(upright, opts);
		const jpgBytes = await canvasToJpegBytes(enhanced, 0.92);
		const embedded = await pdf.embedJpg(jpgBytes);

		const page = pdf.addPage([A4_W_PT, A4_H_PT]);
		const scale = Math.min(availW / enhanced.width, availH / enhanced.height);
		const dw = enhanced.width * scale;
		const dh = enhanced.height * scale;
		const dx = marginPt + (availW - dw) / 2;
		const dy = marginPt + (availH - dh) / 2;
		page.drawImage(embedded, { x: dx, y: dy, width: dw, height: dh });
	}
	return pdf.save();
}

export type CleanScanToolProps = {
	inDesktopApp: boolean;
	fail: (e: unknown) => void;
	onSavePdf: (dataUrl: string, fileName: string) => void | Promise<void>;
	onAddToQueue: (bytes: Uint8Array, fileName: string) => Promise<void>;
	onPrintInApp?: (bytes: Uint8Array, fileName: string) => Promise<void>;
};

function Seg<T extends string>({
	label,
	value,
	options,
	disabled,
	onChange,
}: {
	label: string;
	value: T;
	options: { value: T; label: string; sub?: string }[];
	disabled?: boolean;
	onChange: (v: T) => void;
}) {
	return (
		<div className="idc-control">
			<span className="idc-control-label">{label}</span>
			<div className="seg" role="radiogroup" aria-label={label}>
				{options.map((o) => (
					<button
						key={o.value}
						type="button"
						role="radio"
						aria-checked={value === o.value}
						className={value === o.value ? "on" : ""}
						disabled={disabled}
						onClick={() => onChange(o.value)}
					>
						<span>{o.label}</span>
						{o.sub && <span className="idc-seg-sub">{o.sub}</span>}
					</button>
				))}
			</div>
		</div>
	);
}

export function CleanScanTool({
	inDesktopApp,
	fail,
	onSavePdf,
	onAddToQueue,
	onPrintInApp,
}: CleanScanToolProps) {
	const [pages, setPages] = useState<ScanPage[]>([]);
	const [activeIdx, setActiveIdx] = useState(0);
	const [preset, setPreset] = useState<ScanPreset>("bw");
	const [whiten, setWhiten] = useState(75);
	const [contrast, setContrast] = useState(60);
	const [fitMargins, setFitMargins] = useState(true);
	const [compareMode, setCompareMode] = useState<"cleaned" | "original">("cleaned");
	const [drag, setDrag] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);
	const previewRef = useRef<HTMLCanvasElement>(null);

	const safeIdx = pages.length ? Math.min(activeIdx, pages.length - 1) : 0;
	const activePage = pages[safeIdx] ?? null;

	const addFiles = useCallback(async (fileList: FileList | File[]) => {
		const files = Array.from(fileList);
		if (!files.length) return;
		setError("");
		setBusy(true);
		try {
			const loaded: ScanPage[] = [];
			for (const f of files) {
				const bitmap = await loadPhotoCanvas(f);
				loaded.push({
					id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
					name: f.name,
					bitmap,
					rotation: 0,
				});
			}
			setPages((prev) => {
				const next = [...prev, ...loaded];
				if (prev.length === 0) setActiveIdx(0);
				else setActiveIdx(next.length - 1);
				return next;
			});
			setCompareMode("cleaned");
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setBusy(false);
		}
	}, []);

	// Re-render live A4 preview whenever active page or enhancement settings change
	const previewBitmap = useMemo(() => {
		if (!activePage) return null;
		const upright = rotateCanvas(activePage.bitmap, activePage.rotation, 960);
		if (compareMode === "original" || preset === "original") return upright;
		return enhanceScanCanvas(upright, { preset, whiten, contrast });
	}, [activePage, preset, whiten, contrast, compareMode]);

	useEffect(() => {
		const el = previewRef.current;
		if (!el) return;
		drawA4SheetPreview(
			el,
			previewBitmap,
			fitMargins,
			safeIdx,
			pages.length,
			preset === "original" ? "original" : compareMode,
		);
	}, [previewBitmap, fitMargins, safeIdx, pages.length, compareMode, preset]);

	const ready = pages.length > 0;
	const fileName = `clean-scan-${preset}-${pages.length}p-a4.pdf`;

	const run = async (fn: (bytes: Uint8Array) => Promise<void> | void) => {
		if (!ready || busy) return;
		setBusy(true);
		setError("");
		try {
			const bytes = await buildCleanScanPdf(
				pages,
				{ preset, whiten, contrast },
				fitMargins,
			);
			await fn(bytes);
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
			fail(e);
		} finally {
			setBusy(false);
		}
	};

	const rotateActive = () => {
		if (!activePage) return;
		setPages((prev) =>
			prev.map((p, i) =>
				i === safeIdx
					? { ...p, rotation: ((p.rotation + 90) % 360) as ScanPage["rotation"] }
					: p,
			),
		);
	};

	const removeActive = () => {
		if (!activePage) return;
		setPages((prev) => {
			const next = prev.filter((_, i) => i !== safeIdx);
			setActiveIdx(Math.max(0, Math.min(safeIdx, next.length - 1)));
			return next;
		});
	};

	const slidersDisabled = busy || !ready || preset === "original";

	return (
		<section className="idc-tool cs-tool" aria-label="Photo to Clean Scan Enhancer">
			<div className="idc-controls card">
				<div className="idc-controls-scroll">
					<div className="idc-title-row">
						<span className="idc-title-icon" aria-hidden>
							<ScanLine size={18} />
						</span>
						<div>
							<h3 className="idc-title">Clean scan enhancer</h3>
							<p className="idc-sub">
								Strip shadows &amp; grey backgrounds from phone photos into crisp Xerox A4 prints.
							</p>
						</div>
					</div>

					{!ready ? (
						<button
							type="button"
							className={"pp-drop pp-drop-empty cs-drop-empty" + (drag ? " drag" : "")}
							disabled={busy}
							aria-label="Add document photos"
							onClick={() => inputRef.current?.click()}
							onDragOver={(e) => {
								e.preventDefault();
								setDrag(true);
							}}
							onDragLeave={() => setDrag(false)}
							onDrop={(e) => {
								e.preventDefault();
								setDrag(false);
								if (e.dataTransfer.files?.length) void addFiles(e.dataTransfer.files);
							}}
						>
							<span className="pp-drop-empty-icon" aria-hidden>
								<Upload size={20} />
							</span>
							<span className="pp-drop-empty-copy">
								<span className="idc-slot-empty-title">
									Drop or click to add document photos
								</span>
								<span className="idc-slot-empty-hint">
									JPG, PNG or WebP — add 1 or more pages
								</span>
							</span>
						</button>
					) : (
						<div
							className={"cs-pages-box" + (drag ? " drag" : "")}
							onDragOver={(e) => {
								e.preventDefault();
								setDrag(true);
							}}
							onDragLeave={() => setDrag(false)}
							onDrop={(e) => {
								e.preventDefault();
								setDrag(false);
								if (e.dataTransfer.files?.length) void addFiles(e.dataTransfer.files);
							}}
						>
							<div className="cs-page-strip" role="listbox" aria-label="Uploaded pages">
								{pages.map((p, idx) => (
									<button
										key={p.id}
										type="button"
										role="option"
										aria-selected={idx === safeIdx}
										className={"cs-page-pill" + (idx === safeIdx ? " on" : "")}
										onClick={() => setActiveIdx(idx)}
										title={p.name}
									>
										Page {idx + 1}
									</button>
								))}
								<button
									type="button"
									className="cs-page-pill cs-add-more"
									disabled={busy}
									onClick={() => inputRef.current?.click()}
								>
									<Plus size={13} aria-hidden /> Add more
								</button>
							</div>
							{activePage && (
								<div className="cs-active-bar">
									<span className="cs-active-name" title={activePage.name}>
										{activePage.name}
									</span>
									<div className="cs-active-btns">
										<button
											type="button"
											className="btn secondary small"
											disabled={busy}
											onClick={rotateActive}
										>
											<RotateCw size={13} aria-hidden /> Rotate 90°
										</button>
										<button
											type="button"
											className="btn secondary small pp-clear"
											disabled={busy}
											onClick={removeActive}
											aria-label="Remove page"
										>
											<Trash2 size={13} aria-hidden /> Remove
										</button>
									</div>
								</div>
							)}
						</div>
					)}

					<input
						ref={inputRef}
						type="file"
						multiple
						hidden
						accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
						onChange={(e) => {
							const files = e.currentTarget.files;
							if (files?.length) void addFiles(files);
							e.currentTarget.value = "";
						}}
					/>

					{error && (
						<p className="idc-error" role="alert">
							{error}
						</p>
					)}

					<Seg<ScanPreset>
						label="Scan mode"
						value={preset}
						disabled={busy}
						options={[
							{ value: "bw", label: "Xerox B&W", sub: "Saves toner" },
							{ value: "colour", label: "Clean Colour", sub: "Keeps ink" },
							{ value: "original", label: "Original", sub: "No filter" },
						]}
						onChange={(v) => {
							setPreset(v);
							if (v !== "original") setCompareMode("cleaned");
						}}
					/>

					<div className="cs-sliders">
						<div className="idc-control pp-zoom cs-slider">
							<label className="idc-control-label" htmlFor="cs-whiten">
								Whiten background <span className="pp-zoom-val">{whiten}%</span>
							</label>
							<input
								id="cs-whiten"
								type="range"
								min={0}
								max={100}
								step={1}
								value={whiten}
								disabled={slidersDisabled}
								onChange={(e) => setWhiten(Number(e.target.value))}
							/>
						</div>
						<div className="idc-control pp-zoom cs-slider">
							<label className="idc-control-label" htmlFor="cs-contrast">
								Text contrast <span className="pp-zoom-val">{contrast}%</span>
							</label>
							<input
								id="cs-contrast"
								type="range"
								min={0}
								max={100}
								step={1}
								value={contrast}
								disabled={slidersDisabled}
								onChange={(e) => setContrast(Number(e.target.value))}
							/>
						</div>
					</div>

					<label className="idc-toggle">
						<input
							type="checkbox"
							checked={fitMargins}
							disabled={busy}
							onChange={(e) => setFitMargins(e.target.checked)}
						/>
						<span>
							<strong>Fit to A4 margins</strong>
							<span className="idc-toggle-hint">
								Adds a clean 8 mm white margin so edges never clip on printers
							</span>
						</span>
					</label>
				</div>

				<div className="idc-actions">
					<button
						type="button"
						className="btn"
						disabled={!ready || busy}
						onClick={() =>
							void run((b) => onSavePdf(bytesToDataUrl(b), fileName))
						}
					>
						<Download size={16} aria-hidden /> Save A4 PDF
					</button>
					<button
						type="button"
						className="btn secondary"
						disabled={!ready || busy}
						onClick={() => void run((b) => onAddToQueue(b, fileName))}
					>
						<ListPlus size={16} aria-hidden /> Add to print queue
					</button>
					<button
						type="button"
						className="btn secondary"
						disabled={!ready || busy}
						onClick={() =>
							void run((b) =>
								inDesktopApp && onPrintInApp
									? onPrintInApp(b, fileName)
									: browserPrintPdf(b),
							)
						}
					>
						<Printer size={16} aria-hidden /> Print
					</button>
				</div>
			</div>

			<div className="idc-preview card">
				<div className="idc-preview-head cs-preview-head">
					<div>
						<span className="idc-preview-title">Live A4 preview</span>
						<span className="idc-preview-meta cs-preview-sub">
							{ready
								? `Page ${safeIdx + 1} of ${pages.length} · A4 Portrait (210 × 297 mm)`
								: "A4 Portrait · 210 × 297 mm"}
						</span>
					</div>
					<div
						className="seg cs-compare-pill"
						role="radiogroup"
						aria-label="Compare scan result"
					>
						<button
							type="button"
							role="radio"
							aria-checked={compareMode === "cleaned"}
							className={compareMode === "cleaned" ? "on" : ""}
							disabled={!ready || preset === "original"}
							onClick={() => setCompareMode("cleaned")}
						>
							Cleaned
						</button>
						<button
							type="button"
							role="radio"
							aria-checked={compareMode === "original"}
							className={compareMode === "original" ? "on" : ""}
							disabled={!ready}
							onClick={() => setCompareMode("original")}
						>
							Original
						</button>
					</div>
				</div>
				<div className="idc-sheet-stage">
					<canvas
						ref={previewRef}
						className="idc-sheet cs-sheet"
						data-preset={preset}
						data-compare={compareMode}
						data-pages={pages.length}
						role="img"
						aria-label="Live A4 clean scan preview"
					/>
				</div>
			</div>
		</section>
	);
}

export default CleanScanTool;
