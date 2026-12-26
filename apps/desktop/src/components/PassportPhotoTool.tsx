import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PDFDocument, rgb } from "pdf-lib";
import {
	Download,
	ImagePlus,
	ListPlus,
	Printer,
	RotateCw,
	Trash2,
	Upload,
} from "lucide-react";
import { bytesToDataUrl } from "../lib/pdfTools";
import { browserPrintPdf } from "./IdCardSheetTool";

/* ------------------------------------------------------------------ *
 * Passport Photo Sheet Maker.
 * Tiles one cropped portrait at exact real-world photo size
 * (Indian passport 35 × 45 mm, stamp 20 × 25 mm, US visa 51 × 51 mm)
 * onto a 4×6" photo sheet or A4. Preview and PDF share one millimetre
 * layout, and each photo is embedded in the PDF at its exact mm size.
 * ------------------------------------------------------------------ */

const MM_TO_PT = 72 / 25.4;
const EXPORT_DPI = 300;
/** Outer margin and gap between photos (mm). Chosen so 4×6" landscape fits 8 passport photos (4 × 2). */
const MARGIN_MM = 3;
const GAP_MM = 2;

export type PhotoSizeId = "passport" | "stamp" | "visa";
export type PaperId = "4x6" | "a4";
export type PhotoPosition = "top" | "center" | "bottom";

export const PHOTO_SIZES: Record<
	PhotoSizeId,
	{ label: string; w: number; h: number; dim: string }
> = {
	passport: { label: "Indian Passport", w: 35, h: 45, dim: "35 × 45 mm" },
	stamp: { label: "Stamp size", w: 20, h: 25, dim: "20 × 25 mm" },
	visa: { label: "US / Visa", w: 51, h: 51, dim: "2 × 2 in · 51 × 51 mm" },
};

const PAPER_4X6_SHORT = 4 * 25.4; // 101.6
const PAPER_4X6_LONG = 6 * 25.4; // 152.4

export type Rect = { x: number; y: number; w: number; h: number };

export type SheetLayout = {
	paperW: number;
	paperH: number;
	orientation: "landscape" | "portrait";
	cols: number;
	rows: number;
	/** How many photos are placed (≤ requested copies). */
	placed: number;
	/** Maximum photos that fit on this sheet. */
	capacity: number;
	maxCols: number;
	maxRows: number;
	slots: Rect[];
};

function gridFor(paperW: number, paperH: number, pw: number, ph: number) {
	const cols = Math.max(
		0,
		Math.floor((paperW - 2 * MARGIN_MM + GAP_MM) / (pw + GAP_MM)),
	);
	const rows = Math.max(
		0,
		Math.floor((paperH - 2 * MARGIN_MM + GAP_MM) / (ph + GAP_MM)),
	);
	return { cols, rows, capacity: cols * rows };
}

/** Picks a neat cols × rows arrangement for n photos inside the max grid. */
function arrange(n: number, maxCols: number, maxRows: number, landscape: boolean) {
	let best: { cols: number; rows: number; score: number } | null = null;
	for (let cols = 1; cols <= maxCols; cols++) {
		const rows = Math.ceil(n / cols);
		if (rows > maxRows) continue;
		const waste = cols * rows - n;
		// Prefer no empty slots, then a shape that follows the paper orientation.
		const shape = landscape ? rows / cols : cols / rows;
		const score = waste * 10 + shape;
		if (!best || score < best.score - 1e-9) best = { cols, rows, score };
	}
	if (best) return { cols: best.cols, rows: best.rows };
	return { cols: maxCols, rows: maxRows };
}

export function passportSheetLayout(
	size: PhotoSizeId,
	paper: PaperId,
	copies: number,
): SheetLayout {
	const { w: pw, h: ph } = PHOTO_SIZES[size];
	let paperW: number;
	let paperH: number;
	if (paper === "a4") {
		paperW = 210;
		paperH = 297;
	} else {
		const land = gridFor(PAPER_4X6_LONG, PAPER_4X6_SHORT, pw, ph);
		const port = gridFor(PAPER_4X6_SHORT, PAPER_4X6_LONG, pw, ph);
		// Whichever orientation fits more; landscape on a tie.
		if (land.capacity >= port.capacity) {
			paperW = PAPER_4X6_LONG;
			paperH = PAPER_4X6_SHORT;
		} else {
			paperW = PAPER_4X6_SHORT;
			paperH = PAPER_4X6_LONG;
		}
	}
	const g = gridFor(paperW, paperH, pw, ph);
	const placed = Math.max(0, Math.min(copies, g.capacity));
	const landscape = paperW >= paperH;
	const { cols, rows } =
		placed > 0
			? arrange(placed, g.cols, g.rows, landscape)
			: { cols: 0, rows: 0 };
	const slots: Rect[] = [];
	const gridH = rows * ph + Math.max(0, rows - 1) * GAP_MM;
	const oy = (paperH - gridH) / 2;
	for (let r = 0; r < rows; r++) {
		const inRow = Math.min(cols, placed - r * cols);
		if (inRow <= 0) break;
		const rowW = inRow * pw + (inRow - 1) * GAP_MM;
		const ox = (paperW - rowW) / 2;
		for (let c = 0; c < inRow; c++) {
			slots.push({
				x: ox + c * (pw + GAP_MM),
				y: oy + r * (ph + GAP_MM),
				w: pw,
				h: ph,
			});
		}
	}
	return {
		paperW,
		paperH,
		orientation: landscape ? "landscape" : "portrait",
		cols,
		rows,
		placed,
		capacity: g.capacity,
		maxCols: g.cols,
		maxRows: g.rows,
		slots,
	};
}

const PRESET_COPIES = [2, 4, 6, 8, 12, 16, 24, 32, 36, 48];

/** Copy counts that fit neatly on the chosen paper, plus the sheet maximum. */
export function copyPresets(size: PhotoSizeId, paper: PaperId): number[] {
	const cap = passportSheetLayout(size, paper, 1).capacity;
	const list = PRESET_COPIES.filter((n) => n <= cap);
	if (cap > 0 && !list.includes(cap)) list.push(cap);
	return list.sort((a, b) => a - b);
}

type Photo = {
	bitmap: HTMLCanvasElement;
	name: string;
	rotation: 0 | 90 | 180 | 270;
};

const loadImageEl = (url: string) =>
	new Promise<HTMLImageElement>((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error("This image could not be read."));
		img.src = url;
	});

const MAX_SOURCE_PX = 3000;

async function fileToBitmap(file: File): Promise<HTMLCanvasElement> {
	const ok =
		/^image\/(png|jpe?g|webp)$/i.test(file.type) ||
		/\.(png|jpe?g|webp)$/i.test(file.name);
	if (!ok)
		throw new Error(
			'"' + file.name + '" is not supported. Use a JPG, PNG or WebP photo.',
		);
	const url = URL.createObjectURL(file);
	try {
		const img = await loadImageEl(url);
		const s = Math.min(
			1,
			MAX_SOURCE_PX / Math.max(img.naturalWidth, img.naturalHeight),
		);
		const canvas = document.createElement("canvas");
		canvas.width = Math.max(1, Math.round(img.naturalWidth * s));
		canvas.height = Math.max(1, Math.round(img.naturalHeight * s));
		const ctx = canvas.getContext("2d");
		if (!ctx) throw new Error("Canvas is not available.");
		ctx.fillStyle = "#ffffff";
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
		return canvas;
	} finally {
		URL.revokeObjectURL(url);
	}
}

type CropOpts = { zoom: number; position: PhotoPosition };

/**
 * Renders the cropped photo (rotation + zoom + vertical position) into a
 * canvas of the given pixel size, filling the frame (cover crop).
 */
function renderCrop(
	photo: Photo,
	outW: number,
	outH: number,
	o: CropOpts,
): HTMLCanvasElement {
	const sideways = photo.rotation % 180 !== 0;
	const iw = sideways ? photo.bitmap.height : photo.bitmap.width;
	const ih = sideways ? photo.bitmap.width : photo.bitmap.height;
	const base = Math.max(outW / iw, outH / ih);
	const scale = base * (o.zoom / 100);
	const dw = iw * scale;
	const dh = ih * scale;
	const x = (outW - dw) / 2;
	const y =
		o.position === "top" ? 0 : o.position === "bottom" ? outH - dh : (outH - dh) / 2;
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(outW));
	canvas.height = Math.max(1, Math.round(outH));
	const ctx = canvas.getContext("2d");
	if (!ctx) return canvas;
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = "high";
	ctx.translate(x + dw / 2, y + dh / 2);
	ctx.rotate((photo.rotation * Math.PI) / 180);
	const bw = photo.bitmap.width * scale;
	const bh = photo.bitmap.height * scale;
	ctx.drawImage(photo.bitmap, -bw / 2, -bh / 2, bw, bh);
	return canvas;
}

type SheetOpts = {
	size: PhotoSizeId;
	paper: PaperId;
	copies: number;
	cutLines: boolean;
	photo: Photo | null;
	zoom: number;
	position: PhotoPosition;
};

/** Draws the sheet preview; pxPerMm sets resolution. Returns the layout. */
function drawPreview(
	canvas: HTMLCanvasElement,
	pxPerMm: number,
	o: SheetOpts,
): SheetLayout {
	const layout = passportSheetLayout(o.size, o.paper, o.copies);
	canvas.width = Math.round(layout.paperW * pxPerMm);
	canvas.height = Math.round(layout.paperH * pxPerMm);
	const ctx = canvas.getContext("2d");
	if (!ctx) return layout;
	ctx.setTransform(pxPerMm, 0, 0, pxPerMm, 0, 0);
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(0, 0, layout.paperW, layout.paperH);
	const { w: pw, h: ph } = PHOTO_SIZES[o.size];
	const crop = o.photo
		? renderCrop(o.photo, pw * pxPerMm * 2, ph * pxPerMm * 2, o)
		: null;
	for (const s of layout.slots) {
		if (crop) {
			ctx.drawImage(crop, s.x, s.y, s.w, s.h);
		} else {
			ctx.fillStyle = "#f6f8fb";
			ctx.fillRect(s.x, s.y, s.w, s.h);
			ctx.fillStyle = "#94a3b8";
			ctx.font = "500 3.2px Inter, system-ui, sans-serif";
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			ctx.fillText("Photo", s.x + s.w / 2, s.y + s.h / 2);
		}
		if (o.cutLines || !crop) {
			ctx.save();
			ctx.strokeStyle = crop ? "#b8c2cf" : "#cbd5e1";
			ctx.lineWidth = 0.2;
			ctx.setLineDash([1.4, 1.1]);
			ctx.strokeRect(s.x, s.y, s.w, s.h);
			ctx.restore();
		}
	}
	return layout;
}

function pageSizePt(layout: SheetLayout, paper: PaperId): [number, number] {
	if (paper === "4x6")
		return layout.orientation === "landscape" ? [432, 288] : [288, 432];
	return [layout.paperW * MM_TO_PT, layout.paperH * MM_TO_PT];
}

export async function passportSheetToPdf(o: SheetOpts): Promise<Uint8Array> {
	if (!o.photo) throw new Error("Upload a photo first.");
	const layout = passportSheetLayout(o.size, o.paper, o.copies);
	const { w: pw, h: ph } = PHOTO_SIZES[o.size];
	const crop = renderCrop(
		o.photo,
		(pw / 25.4) * EXPORT_DPI,
		(ph / 25.4) * EXPORT_DPI,
		o,
	);
	const blob = await new Promise<Blob | null>((res) =>
		crop.toBlob(res, "image/jpeg", 0.95),
	);
	if (!blob) throw new Error("Could not prepare the photo.");
	const doc = await PDFDocument.create();
	const img = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
	const [pageW, pageH] = pageSizePt(layout, o.paper);
	const page = doc.addPage([pageW, pageH]);
	// Map millimetres (top-left origin) to PDF points (bottom-left origin),
	// using the exact page size so 4×6" is exactly 432 × 288 pt.
	const sx = pageW / layout.paperW;
	const sy = pageH / layout.paperH;
	for (const s of layout.slots) {
		page.drawImage(img, {
			x: s.x * sx,
			y: pageH - (s.y + s.h) * sy,
			width: s.w * sx,
			height: s.h * sy,
		});
		if (o.cutLines) {
			page.drawRectangle({
				x: s.x * sx,
				y: pageH - (s.y + s.h) * sy,
				width: s.w * sx,
				height: s.h * sy,
				borderColor: rgb(0.72, 0.76, 0.81),
				borderWidth: 0.4,
				borderDashArray: [3, 2],
			});
		}
	}
	doc.setTitle(
		"Passport photos (" + (o.paper === "4x6" ? "4×6 inch" : "A4") + ")",
	);
	doc.setCreator("PrintHub");
	return doc.save();
}

export type PassportPhotoToolProps = {
	onSavePdf: (dataUrl: string, name: string) => Promise<void> | void;
	onAddToQueue: (bytes: Uint8Array, name: string) => Promise<void>;
	onPrintInApp?: (bytes: Uint8Array, name: string) => Promise<void>;
	inDesktopApp: boolean;
	fail: (e: unknown) => void;
};

function Seg<T extends string | number>({
	label,
	value,
	options,
	onChange,
	disabled,
	hint,
}: {
	label: string;
	value: T;
	options: { value: T; label: string; sub?: string; disabled?: boolean }[];
	onChange: (v: T) => void;
	disabled?: boolean;
	hint?: string;
}) {
	return (
		<div className="idc-control">
			<span className="idc-control-label">{label}</span>
			<div className="seg idc-seg pp-seg" role="group" aria-label={label}>
				{options.map((op) => (
					<button
						key={String(op.value)}
						type="button"
						className={(op.value === value ? "on" : "") + (op.sub ? " pp-seg-stacked" : "")}
						aria-pressed={op.value === value}
						disabled={disabled || op.disabled}
						onClick={() => onChange(op.value)}
					>
						<span>{op.label}</span>
						{op.sub && <span className="pp-seg-sub">{op.sub}</span>}
					</button>
				))}
			</div>
			{hint && <p className="pp-hint">{hint}</p>}
		</div>
	);
}

const fmtMm = (n: number) =>
	Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");

export function PassportPhotoTool({
	onSavePdf,
	onAddToQueue,
	onPrintInApp,
	inDesktopApp,
	fail,
}: PassportPhotoToolProps) {
	const [photo, setPhoto] = useState<Photo | null>(null);
	const [zoom, setZoom] = useState(100);
	const [position, setPosition] = useState<PhotoPosition>("top");
	const [size, setSize] = useState<PhotoSizeId>("passport");
	const [paper, setPaper] = useState<PaperId>("4x6");
	const [copies, setCopies] = useState(8);
	const [cutLines, setCutLines] = useState(true);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [drag, setDrag] = useState(false);
	const previewRef = useRef<HTMLCanvasElement>(null);
	const inputRef = useRef<HTMLInputElement>(null);

	const presets = useMemo(() => copyPresets(size, paper), [size, paper]);
	const layout = useMemo(
		() => passportSheetLayout(size, paper, copies),
		[size, paper, copies],
	);

	// Keep copies within what fits when size or paper changes.
	useEffect(() => {
		if (!presets.length) return;
		if (!presets.includes(copies)) {
			const below = presets.filter((n) => n <= copies);
			setCopies(below.length ? below[below.length - 1] : presets[0]);
		}
	}, [presets, copies]);

	const pick = async (file: File) => {
		setError("");
		try {
			const bitmap = await fileToBitmap(file);
			setPhoto({ bitmap, name: file.name, rotation: 0 });
		} catch (e) {
			setError(e instanceof Error ? e.message : "Could not read this photo.");
		}
	};

	const opts = useMemo<SheetOpts>(
		() => ({ size, paper, copies, cutLines, photo, zoom, position }),
		[size, paper, copies, cutLines, photo, zoom, position],
	);

	useEffect(() => {
		const canvas = previewRef.current;
		if (!canvas) return;
		const draw = () => {
			const stage = canvas.parentElement;
			const availW = (stage?.clientWidth || 480) - 32;
			const availH = Math.max(320, Math.min(window.innerHeight - 230, 640));
			const cssW = Math.max(
				120,
				Math.min(availW, (availH * layout.paperW) / layout.paperH),
			);
			canvas.style.width = cssW + "px";
			const dpr = Math.min(window.devicePixelRatio || 1, 2);
			drawPreview(canvas, (cssW * dpr) / layout.paperW, opts);
		};
		draw();
		const ro = new ResizeObserver(draw);
		if (canvas.parentElement) ro.observe(canvas.parentElement);
		window.addEventListener("resize", draw);
		return () => {
			ro.disconnect();
			window.removeEventListener("resize", draw);
		};
	}, [opts, layout.paperW, layout.paperH]);

	const fileName =
		paper === "4x6" ? "passport-photos-4x6.pdf" : "passport-photos-a4.pdf";

	const run = useCallback(
		async (fn: (bytes: Uint8Array) => Promise<void> | void) => {
			if (!photo) return;
			setBusy(true);
			setError("");
			try {
				await fn(await passportSheetToPdf(opts));
			} catch (e) {
				fail(e);
			} finally {
				setBusy(false);
			}
		},
		[photo, opts, fail],
	);

	const ready = Boolean(photo);
	const sizeInfo = PHOTO_SIZES[size];
	const paperLabel =
		paper === "4x6"
			? "4×6 in photo paper · " +
				fmtMm(layout.paperW) +
				" × " +
				fmtMm(layout.paperH) +
				" mm · " +
				(layout.orientation === "landscape" ? "Landscape" : "Portrait")
			: "A4 · 210 × 297 mm";

	return (
		<section className="idc-tool pp-tool" aria-label="Passport photo sheet maker">
			<div className="idc-controls card">
				<div className="idc-controls-scroll">
					<div className="idc-title-row">
						<span className="idc-title-icon" aria-hidden>
							<ImagePlus size={18} />
						</span>
						<div>
							<h2 className="idc-title">Passport photos</h2>
							<p className="idc-sub">
								One photo, cropped to real size and printed as many copies on one sheet.
							</p>
						</div>
					</div>

					{photo ? (
					<div className="pp-photo-row is-filled">
						<button
							type="button"
							className={"pp-drop filled" + (drag ? " drag" : "")}
							disabled={busy}
							aria-label="Replace photo"
							onClick={() => inputRef.current?.click()}
							onDragOver={(e) => {
								e.preventDefault();
								setDrag(true);
							}}
							onDragLeave={() => setDrag(false)}
							onDrop={(e) => {
								e.preventDefault();
								setDrag(false);
								const f = e.dataTransfer.files?.[0];
								if (f) void pick(f);
							}}
						>
							<canvas
								className="pp-thumb"
								ref={(el) => {
									if (!el || !photo) return;
									const c = renderCrop(photo, 140, (140 * sizeInfo.h) / sizeInfo.w, {
										zoom,
										position,
									});
									el.width = c.width;
									el.height = c.height;
									el.getContext("2d")?.drawImage(c, 0, 0);
								}}
								aria-label="Cropped photo preview"
							/>
						</button>
						<div className="pp-photo-side">
							<p className="pp-photo-name" title={photo.name}>
								{photo.name}
							</p>
							<div className="pp-photo-btns">
								<button
									type="button"
									className="btn secondary small"
									disabled={busy}
									onClick={() =>
										setPhoto((p) =>
											p
												? {
														...p,
														rotation: ((p.rotation + 90) % 360) as Photo["rotation"],
													}
												: p,
										)
									}
								>
									<RotateCw size={14} aria-hidden /> Rotate 90°
								</button>
								<button
									type="button"
									className="btn secondary small"
									disabled={busy}
									onClick={() => inputRef.current?.click()}
								>
									<Upload size={14} aria-hidden /> Replace
								</button>
								<button
									type="button"
									className="btn secondary small pp-clear"
									disabled={busy}
									onClick={() => {
										setPhoto(null);
										setZoom(100);
										setPosition("top");
									}}
								>
									<Trash2 size={14} aria-hidden /> Clear
								</button>
							</div>
						</div>
					</div>
					) : (
					<button
						type="button"
						className={"pp-drop pp-drop-empty" + (drag ? " drag" : "")}
						disabled={busy}
						aria-label="Upload photo"
						onClick={() => inputRef.current?.click()}
						onDragOver={(e) => {
							e.preventDefault();
							setDrag(true);
						}}
						onDragLeave={() => setDrag(false)}
						onDrop={(e) => {
							e.preventDefault();
							setDrag(false);
							const f = e.dataTransfer.files?.[0];
							if (f) void pick(f);
						}}
					>
						<span className="pp-drop-empty-icon" aria-hidden>
							<Upload size={20} />
						</span>
						<span className="pp-drop-empty-copy">
							<span className="idc-slot-empty-title">Drop or click to add a photo</span>
							<span className="idc-slot-empty-hint">JPG, PNG or WebP — zoom &amp; align after uploading</span>
						</span>
					</button>
					)}
					<input
						ref={inputRef}
						type="file"
						hidden
						accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
						onChange={(e) => {
							const f = e.currentTarget.files?.[0];
							e.currentTarget.value = "";
							if (f) void pick(f);
						}}
					/>
					{error && (
						<p className="idc-error" role="alert">
							{error}
						</p>
					)}

					<div className="pp-adjust">
						<div className="idc-control pp-zoom">
							<label className="idc-control-label" htmlFor="pp-zoom">
								Zoom <span className="pp-zoom-val">{zoom}%</span>
							</label>
							<input
								id="pp-zoom"
								type="range"
								min={100}
								max={180}
								step={1}
								value={zoom}
								disabled={busy || !photo}
								onChange={(e) => setZoom(Number(e.target.value))}
							/>
						</div>
						<Seg<PhotoPosition>
							label="Position"
							value={position}
							disabled={busy || !photo}
							options={[
								{ value: "top", label: "Top" },
								{ value: "center", label: "Center" },
								{ value: "bottom", label: "Bottom" },
							]}
							onChange={setPosition}
						/>
					</div>

					<label className="idc-toggle">
						<input
							type="checkbox"
							checked={cutLines}
							disabled={busy}
							onChange={(e) => setCutLines(e.target.checked)}
						/>
						<span>
							<strong>Light cut lines</strong>
							<span className="idc-toggle-hint">
								Thin dashed border around each photo for easy cutting
							</span>
						</span>
					</label>

					<Seg<PhotoSizeId>
						label="Photo size"
						value={size}
						disabled={busy}
						options={(Object.keys(PHOTO_SIZES) as PhotoSizeId[]).map((id) => ({
							value: id,
							label: PHOTO_SIZES[id].label,
							sub: PHOTO_SIZES[id].dim,
						}))}
						onChange={setSize}
					/>

					<Seg<PaperId>
						label="Paper"
						value={paper}
						disabled={busy}
						options={[
							{ value: "4x6", label: "4×6 in Photo", sub: "101.6 × 152.4 mm" },
							{ value: "a4", label: "A4 Sheet", sub: "210 × 297 mm" },
						]}
						onChange={setPaper}
					/>

					<Seg<number>
						label="Copies on sheet"
						value={copies}
						disabled={busy}
						options={presets.map((n) => ({
							value: n,
							label: String(n),
							sub: n === layout.capacity ? "Max" : undefined,
						}))}
						onChange={setCopies}
					/>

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
						<Download size={16} aria-hidden /> Save PDF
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
				<div className="idc-preview-head">
					<span className="idc-preview-title">Live sheet preview</span>
					<span className="idc-preview-meta">
						{paperLabel} · {layout.placed} {layout.placed === 1 ? "copy" : "copies"} ·{" "}
						{sizeInfo.label} {sizeInfo.w} × {sizeInfo.h} mm
					</span>
				</div>
				<div className="idc-sheet-stage pp-stage">
					<canvas
						ref={previewRef}
						className="pp-sheet"
						data-paper={paper}
						data-orientation={layout.orientation}
						data-copies={layout.placed}
						role="img"
						aria-label="Sheet preview with passport photo copies"
					/>
				</div>
			</div>
		</section>
	);
}

export default PassportPhotoTool;
